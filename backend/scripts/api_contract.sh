#!/usr/bin/env bash
# Captures the backend HTTP API contract as a normalized transcript.
#
# Usage:
#   backend/scripts/api_contract.sh              print transcript to stdout
#   backend/scripts/api_contract.sh --diff      replay and diff against api_contract_baseline.txt
#
# Prerequisites: docker compose up -d redis, repo root .env present.
# The script seeds two users and a session for each, then removes them on exit.
# Normalizations (both runs get them, so the diff only shows real changes):
#   - Date and Content-Length headers dropped (Content-Length reflects the
#     raw body, which contains generated values the transcript normalizes)
#   - Header block sorted
#   - Location query strings dropped (OAuth client_id and random state)
#   - "message" JSON values dropped (error codes and status codes carry the contract)
#   - Generated UUIDs, ISO timestamps, and JWTs replaced with placeholders

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKEND="$ROOT/backend"
OUT="$(mktemp /tmp/opencode/api_contract.XXXXXX)"
trap 'rm -f "$OUT"; [ -n "${SRV:-}" ] && kill "$SRV" 2>/dev/null || true' EXIT

PIN_TOKEN="11111111-1111-1111-1111-111111111111"
PIN_USER='{"id":"11111111-1111-1111-1111-111111111111","email":"pin@test.local","display_name":"Pin User","avatar_url":"https://example.com/a.png","provider":"google","created_at":"2026-01-01T00:00:00Z"}'
OTHER_TOKEN="22222222-2222-2222-2222-222222222222"
OTHER_USER='{"id":"22222222-2222-2222-2222-222222222222","email":"pin2@test.local","display_name":"Pin Two","avatar_url":"","provider":"google","created_at":"2026-01-01T00:00:00Z"}'

set -a
# shellcheck disable=SC1091
source "$ROOT/.env"
set +a
PORT="${BACKEND_PORT:-8999}"
BASE="http://127.0.0.1:$PORT"

db_cleanup() {
  for uid in "$PIN_TOKEN" "$OTHER_TOKEN"; do
    room_ids=$(docker exec cinevibe-redis redis-cli --no-raw SMEMBERS "user:$uid:rooms" 2>/dev/null | tr -d '\r')
    for rid in $room_ids; do
      docker exec cinevibe-redis redis-cli --no-raw DEL \
        "room:$rid" "room:$rid:participants" "room:$rid:speakers" "room:$rid:hand_raises" >/dev/null 2>&1 || true
      docker exec cinevibe-redis redis-cli --no-raw ZREM rooms:live "$rid" >/dev/null 2>&1 || true
    done
    docker exec cinevibe-redis redis-cli --no-raw DEL \
      "user:$uid" "user:$uid:rooms" "user:$uid:presence" "session:$uid" >/dev/null 2>&1 || true
  done
  docker exec cinevibe-redis redis-cli --no-raw DEL \
    "user:email:pin@test.local" "user:email:pin2@test.local" \
    "user:provider:google:pin-provider" "user:provider:google:pin2-provider" >/dev/null 2>&1 || true
  # Each run makes three rate-limited POST /api/rooms calls, so a rerun inside
  # the same minute window would trip the app's own 10-per-minute limit.
  docker exec cinevibe-redis sh -c \
    "redis-cli --scan --pattern 'ratelimit:127.0.0.1:*' | xargs -r redis-cli DEL" >/dev/null 2>&1 || true
}

db_cleanup
docker exec cinevibe-redis redis-cli --no-raw SET "user:$PIN_TOKEN" "$PIN_USER" >/dev/null
docker exec cinevibe-redis redis-cli --no-raw SET "user:$OTHER_TOKEN" "$OTHER_USER" >/dev/null
docker exec cinevibe-redis redis-cli --no-raw SET "user:email:pin@test.local" "$PIN_TOKEN" >/dev/null
docker exec cinevibe-redis redis-cli --no-raw SET "user:email:pin2@test.local" "$OTHER_TOKEN" >/dev/null
docker exec cinevibe-redis redis-cli --no-raw SET "user:provider:google:pin-provider" "$PIN_TOKEN" >/dev/null
docker exec cinevibe-redis redis-cli --no-raw SET "user:provider:google:pin2-provider" "$OTHER_TOKEN" >/dev/null

docker exec cinevibe-redis redis-cli --no-raw SET "session:$PIN_TOKEN" "$PIN_USER" EX 3600 >/dev/null
docker exec cinevibe-redis redis-cli --no-raw SET "session:$OTHER_TOKEN" "$OTHER_USER" EX 3600 >/dev/null

(cd "$BACKEND" && go build -o "$OUT-server" ./cmd/server)
"$OUT-server" >"$OUT-log" 2>&1 &
SRV=$!
trap 'db_cleanup; rm -f "$OUT" "$OUT-server" "$OUT-log"; kill "${SRV:-}" 2>/dev/null || true' EXIT

for _ in $(seq 1 60); do
  curl -sf -o /dev/null "$BASE/api/health" && break
  sleep 0.5
done
curl -sf -o /dev/null "$BASE/api/health"

TRANSCRIPT="$OUT-transcript"
BODYF="$OUT-body"
HDRF="$OUT-headers"

req() {
  local label="$1"
  shift
  local code
  code=$(curl -s -o "$BODYF" -w '%{http_code}' -D "$HDRF" "$@")
  {
    echo "### $label"
    echo "STATUS $code"
    tr -d '\r' <"$HDRF" | grep -viE '^(date|content-length):' | sort
    printf 'BODY %s\n' "$(tr -d '\n' <"$BODYF")"
  } | sed -E \
    -e 's/^([Ll]ocation: [^?]+)\?.*/\1<NORMALIZED>/' \
    -e 's/"message":"[^"]*"/"message":"<NORMALIZED>"/g' \
    -e 's/state=[A-Za-z0-9%._~-]*/state=<NORMALIZED>/g' \
    -e 's/client_id=[^&"]*/client_id=<NORMALIZED>/g' \
    -e 's/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/<UUID>/g' \
    -e 's/[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})/<TS>/g' \
    -e 's/eyJ[A-Za-z0-9._-]+/<JWT>/g' >>"$TRANSCRIPT"
}

note() {
  printf '### %s\nVALUE %s\n' "$1" "$2" >>"$TRANSCRIPT"
}

UA="Authorization: Bearer $PIN_TOKEN"
ID="00000000-0000-0000-0000-000000000000"

req "GET /api/health" "$BASE/api/health"
req "GET /api/nope" "$BASE/api/nope"
req "POST /api/health" -X POST "$BASE/api/health"
req "GET /api/health with-origin" -H "Origin: http://localhost:3000" "$BASE/api/health"
req "GET /api/health disallowed-origin" -H "Origin: https://evil.example" "$BASE/api/health"
req "GET /api/users/me no-token with-origin" -H "Origin: http://localhost:3000" "$BASE/api/users/me"
req "GET /api/rooms/ trailing-slash" "$BASE/api/rooms/"
req "OPTIONS /api/health preflight" -X OPTIONS -H "Origin: http://localhost:3000" -H "Access-Control-Request-Method: GET" "$BASE/api/health"
req "OPTIONS /api/rooms preflight" -X OPTIONS -H "Origin: http://localhost:3000" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: authorization,content-type" "$BASE/api/rooms"
req "OPTIONS /api/rooms disallowed-origin" -X OPTIONS -H "Origin: https://evil.example" -H "Access-Control-Request-Method: GET" "$BASE/api/rooms"
req "GET /api/auth/google" "$BASE/api/auth/google"
req "GET /api/auth/google/callback no-code" "$BASE/api/auth/google/callback?error=1"
req "GET /api/users/me no-token" "$BASE/api/users/me"
req "GET /api/users/me bad-token" -H "Authorization: Bearer garbage" "$BASE/api/users/me"
req "GET /api/movies/search no-token" "$BASE/api/movies/search?q=x"
req "GET /api/rooms no-token" "$BASE/api/rooms"
req "GET /api/rooms/mine no-token" "$BASE/api/rooms/mine"
req "POST /api/rooms no-token" -X POST "$BASE/api/rooms"
req "GET /api/rooms/:id no-token" "$BASE/api/rooms/$ID"
req "POST /api/rooms/:id/join no-token" -X POST "$BASE/api/rooms/$ID/join"
req "POST /api/rooms/:id/leave no-token" -X POST "$BASE/api/rooms/$ID/leave"
req "PATCH /api/rooms/:id/mode no-token" -X PATCH -H "Content-Type: application/json" -d '{"mode":"open"}' "$BASE/api/rooms/$ID/mode"
req "PATCH /api/rooms/:id/lock no-token" -X PATCH -H "Content-Type: application/json" -d '{"locked":true}' "$BASE/api/rooms/$ID/lock"
req "POST /api/rooms/:id/close no-token" -X POST "$BASE/api/rooms/$ID/close"
req "GET /ws/room/:id no-token" "$BASE/ws/room/$ID"
req "GET /api/users/me ok" -H "$UA" "$BASE/api/users/me"
req "GET /api/rooms/mine ok" -H "$UA" "$BASE/api/rooms/mine"
req "POST /api/auth/refresh ok" -X POST -H "$UA" "$BASE/api/auth/refresh"
req "POST /api/rooms empty-body" -X POST -H "$UA" -H "Content-Type: application/json" -d '{}' "$BASE/api/rooms"
req "POST /api/rooms bad-mode" -X POST -H "$UA" -H "Content-Type: application/json" -d '{"title":"pin","room_mode":"banana","movies":[{"tmdb_id":1,"title":"m","poster_path":"","release_date":"","genre_ids":[]}]}' "$BASE/api/rooms"

OTHER="Authorization: Bearer $OTHER_TOKEN"

req "POST /api/rooms create pin-room" -X POST -H "$UA" -H "Content-Type: application/json" \
  -d '{"title":"pin-room","tags":[],"room_mode":"open","movies":[{"tmdb_id":1,"title":"Pin Movie","poster_path":"","release_date":"","genre_ids":[28]}]}' \
  "$BASE/api/rooms"
ROOM_ID=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["room"]["id"])' "$BODYF" 2>/dev/null || true)
if [ -z "$ROOM_ID" ]; then
  echo "create pin-room failed, body: $(cat "$BODYF")" >&2
  exit 1
fi

req "POST /api/rooms/:id/join master" -X POST -H "$UA" "$BASE/api/rooms/$ROOM_ID/join"
req "POST /api/rooms/:id/close master" -X POST -H "$UA" "$BASE/api/rooms/$ROOM_ID/close"
note "PRESENCE pointer after close" "$(docker exec cinevibe-redis redis-cli --no-raw EXISTS "user:$PIN_TOKEN:presence" | tr -d '\r')"
req "POST /api/rooms/:id/join closed-by-other" -X POST -H "$OTHER" "$BASE/api/rooms/$ROOM_ID/join"
req "GET /ws/room/:id closed" -H "$UA" "$BASE/ws/room/$ROOM_ID"
req "POST /api/rooms/:id/join master-reopen" -X POST -H "$UA" "$BASE/api/rooms/$ROOM_ID/join"
req "PATCH /api/rooms/:id/lock" -X PATCH -H "$UA" -H "Content-Type: application/json" -d '{"locked":true}' "$BASE/api/rooms/$ROOM_ID/lock"
req "POST /api/rooms/:id/join locked-by-other" -X POST -H "$OTHER" "$BASE/api/rooms/$ROOM_ID/join"
req "PATCH /api/rooms/:id/unlock" -X PATCH -H "$UA" -H "Content-Type: application/json" -d '{"locked":false}' "$BASE/api/rooms/$ROOM_ID/lock"
req "GET /ws/room/:id live" -H "$UA" "$BASE/ws/room/$ROOM_ID"

db_cleanup
kill "$SRV" 2>/dev/null || true
wait "$SRV" 2>/dev/null || true

if [ "${1:-}" = "--diff" ]; then
  if diff -u "$ROOT/backend/scripts/api_contract_baseline.txt" "$TRANSCRIPT"; then
    echo "api contract: PASS"
  else
    echo "api contract: FAIL (see diff above)"
    exit 1
  fi
else
  cat "$TRANSCRIPT"
fi
