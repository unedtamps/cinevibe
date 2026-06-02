# Cinevibe

Voice-based social club for cinephiles — real-time audio discussions about films.

[![build](https://img.shields.io/github/actions/workflow/status/unedtamps/cinevibe/build.yaml?branch=master&label=build)](../../actions/workflows/build.yaml)
[![Go](https://img.shields.io/badge/Go-1.24-00ADD8?logo=go)](backend/go.mod)
[![Node](https://img.shields.io/badge/Node-20-339933?logo=node.js)](frontend/package.json)
[![Docker Hub backend](https://img.shields.io/docker/pulls/unedotamps/cinevibe-backend?logo=docker&label=backend)](https://hub.docker.com/r/unedotamps/cinevibe-backend)
[![Docker Hub frontend](https://img.shields.io/docker/pulls/unedotamps/cinevibe-frontend?logo=docker&label=frontend)](https://hub.docker.com/r/unedotamps/cinevibe-frontend)

## Structure

```
├── backend/             # Go backend (Gin + WebSocket + LiveKit)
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
├── docker-compose.yml   # postgres, redis, backend, frontend
├── Makefile             # dev / dev-frontend / dev-backend
├── .env.example         # all config in one place
└── .envrc               # direnv auto-loads .env
```

## Quick Start

### Dependencies

- **Go** 1.24+ and **Node.js** 20+
- **PostgreSQL** 17 and **Redis** 8.6 (via Docker or local)
- [direnv](https://direnv.net/) (auto-loads `.env`)

### Infrastructure

```bash
docker compose up -d postgres redis   # start DB + cache
```

### Backend

```bash
direnv allow                          # one-time, trusts .envrc
go run ./backend/cmd/server           # start on :8999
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

OAuth login via Google. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URL` in `.env`.

## Voice (WebRTC)

Uses [LiveKit Cloud](https://livekit.io). Set `NEXT_PUBLIC_LIVEKIT_URL` in the root `.env` (consumed by the frontend build via the Docker build arg) and `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` in `.env`.

## Movies (TMDB)

Movie search is proxied through the backend. Set `TMDB_API_KEY` in `.env` — it is used server-side only and never exposed to the browser.

## Makefile (root)

| Target | Description |
|--------|-------------|
| `make dev` | Run frontend + backend in parallel |
| `make dev-frontend` | `cd frontend && npm run dev` (loads `.env` via direnv) |
| `make dev-backend` | `go run ./backend/cmd/server` (loads `.env` via direnv) |

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Motion, livekit-client, @livekit/components-react |
| Backend | Go 1.24, Gin, gorilla/websocket, pgx/v5, go-redis/v9, golang-migrate/v4, livekit/protocol |
| Database | PostgreSQL 17 |
| Cache | Redis 8.6 |
| WebRTC | LiveKit Cloud |
| Auth | Google OAuth 2.0 |
| Movies | TMDB API (server-side proxy) |
