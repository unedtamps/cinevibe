# Cinevibe

Voice-based social club for cinephiles — real-time audio discussions about films.

[![build](https://github.com/unedtamps/cinevibe/actions/workflows/build.yaml/badge.svg)](https://github.com/unedtamps/cinevibe/actions/workflows/build.yaml)
[![Go](https://img.shields.io/badge/Go-1.24-00ADD8?logo=go)](backend/go.mod)
[![Node](https://img.shields.io/badge/Node-20-339933?logo=node.js)](frontend/package.json)
[![Docker Hub backend](https://img.shields.io/docker/pulls/unedotamps/cinevibe-backend?logo=docker&label=backend)](https://hub.docker.com/r/unedotamps/cinevibe-backend)
[![Docker Hub frontend](https://img.shields.io/docker/pulls/unedotamps/cinevibe-frontend?logo=docker&label=frontend)](https://hub.docker.com/r/unedotamps/cinevibe-frontend)

## Structure

```
├── backend/             # Go backend (chi + WebSocket + LiveKit)
│   ├── cmd/server/      # entrypoint (main.go)
│   ├── config/          # env-driven config
│   └── internal/
│       ├── api/         # HTTP routes, middleware, websocket
│       ├── store/       # postgres store + embedded migrations
│       ├── oauth/       # Google OAuth flow
│       ├── tmdb/        # movie search proxy
│       └── webrtc/      # LiveKit token issuance
├── frontend/            # Next.js 16 frontend
│   └── app/             # routes, components, lib
├── docs/                # storage layout (mermaid)
├── docker-compose.yml   # postgres, livekit, backend, frontend
├── docker-compose.e2e.yml # isolated test stack (ports 8998, 5433, 8081)
├── Makefile             # dev / dev-frontend / dev-backend
└── .env.example         # all config in one place
```

## Quick Start

### Dependencies

- **Go** 1.24+ and **Node.js** 20+
- **PostgreSQL** 17 (via Docker or local, migrations run automatically at startup)
- [Infisical CLI](https://infisical.com/docs/cli/overview) (logged in, secrets in the project's `dev` environment)

### Infrastructure

```bash
make infra-up                         # start Postgres + LiveKit (env via infisical)
```

Postgres listens on `localhost:5432` (user `cinevibe`, password `cinevibe`, db `cinevibe`). Browse it with `psql postgres://cinevibe:cinevibe@localhost:5432/cinevibe`.

### Backend

```bash
make dev-backend                      # start on :8999 (secrets via infisical)
```

### Frontend

```bash
cd frontend
npm install
npm run dev                           # start on :3000
```

### Run both at once

```bash
make dev                              # frontend (:3000) + backend (:8999) in parallel
```

## Auth

OAuth login via Google. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URL` in the Infisical `dev` environment.

## Voice (WebRTC)

Audio goes through [LiveKit](https://livekit.io).

**Local development:** run LiveKit with Docker.

```bash
make infra-up    # ws://localhost:7880
```

In the Infisical `dev` environment:
- `NEXT_PUBLIC_LIVEKIT_URL=ws://localhost:7880`
- `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` — the compose service and the backend read the same pair, so the backend's tokens are always accepted. The secret must be at least 32 characters.

**Production:** use [LiveKit Cloud](https://livekit.io) (or self-host). Set `NEXT_PUBLIC_LIVEKIT_URL` to its `wss://` URL (consumed by the frontend build via the Docker build arg) and `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` in `.env`.

## Movies (TMDB)

Movie search is proxied through the backend. Set `TMDB_API_KEY` in the Infisical `dev` environment — it is used server-side only and never exposed to the browser.

## Makefile (root)

| Target | Description |
|--------|-------------|
| `make dev` | Run frontend + backend in parallel |
| `make dev-frontend` | `cd frontend && infisical run --env=dev -- npm run dev` |
| `make dev-backend` | `cd backend && infisical run --env=dev -- go run cmd/server/main.go` |
| `make infra-up` | `docker compose up -d postgres livekit` (env via infisical) |
| `make compose-up` | Full stack in Docker (env via infisical) |
| `make test-integration` | In-process tests against Postgres on :5433, stubbed Google and TMDB |
| `make test-e2e` | Build the e2e stack, run the containerized tests, tear it down |

## Tests

Both suites are isolated from the dev stack. They use their own project, ports, and a stub service for Google and TMDB, so nothing touches your data or the network.

`make test-integration` starts PostgreSQL from `docker-compose.e2e.yml` on port 5433 and runs `go test -tags=integration ./integration`. The router runs in-process with stub OAuth and TMDB servers, and the tests cover login, the room lifecycle and its join gates, WebSocket roles, and movie search. They also pin the HTTP boundary: CORS headers and the disallowed-origin 403, the exact 404 text, the trailing-slash redirect, and the 401 shape.

`make test-e2e` builds the backend image and brings up the full stack from `docker-compose.e2e.yml` under the `cinevibe-e2e` project. Tests hit the real HTTP and WebSocket surface on port 8998, then the stack is torn down with its volumes.

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Motion, livekit-client, @livekit/components-react |
| Backend | Go 1.24, chi, gorilla/websocket, pgx/v5, golang-migrate/v4, livekit/protocol |
| Storage | PostgreSQL 17 (migrations at startup) |
| WebRTC | LiveKit (Cloud in prod, local Docker in dev) |
| Auth | Google OAuth 2.0 |
| Movies | TMDB API (server-side proxy) |
