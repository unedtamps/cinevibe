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
│       ├── store/       # postgres + redis
│       ├── oauth/       # Google OAuth flow
│       ├── tmdb/        # movie search proxy
│       └── webrtc/      # LiveKit token issuance
├── frontend/            # Next.js 16 frontend
│   └── app/             # routes, components, lib
├── docs/                # database schema (mermaid)
├── docker-compose.yml   # postgres, redis, livekit, backend, frontend
├── Makefile             # dev / dev-frontend / dev-backend
└── .env.example         # all config in one place
```

## Quick Start

### Dependencies

- **Go** 1.24+ and **Node.js** 20+
- **PostgreSQL** 17 and **Redis** 8.6 (via Docker or local)
- [Infisical CLI](https://infisical.com/docs/cli/overview) (logged in, secrets in the project's `dev` environment)

### Infrastructure

```bash
make infra-up                         # start DB + cache + LiveKit (env via infisical)
```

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
| `make infra-up` | `docker compose up -d postgres redis livekit` (env via infisical) |
| `make compose-up` | Full stack in Docker (env via infisical) |

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Motion, livekit-client, @livekit/components-react |
| Backend | Go 1.24, chi, gorilla/websocket, pgx/v5, go-redis/v9, golang-migrate/v4, livekit/protocol |
| Database | PostgreSQL 17 |
| Cache | Redis 8.6 |
| WebRTC | LiveKit (Cloud in prod, local Docker in dev) |
| Auth | Google OAuth 2.0 |
| Movies | TMDB API (server-side proxy) |
