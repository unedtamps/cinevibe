# Cinevibe

Voice-based social club for cinephiles — real-time audio discussions about films.

[![build](https://github.com/unedtamps/cinevibe/actions/workflows/build.yaml/badge.svg)](https://github.com/unedtamps/cinevibe/actions/workflows/build.yaml)
=======

[![build](https://img.shields.io/github/actions/workflow/status/unedtamps/cinevibe/build.yaml?branch=master&label=build)](../../actions/workflows/build.yaml)
[![Go](https://img.shields.io/badge/Go-1.24-00ADD8?logo=go)](backend/go.mod)
[![Node](https://img.shields.io/badge/Node-20-339933?logo=node.js)](frontend/package.json)
[![Docker Hub backend](https://img.shields.io/docker/pulls/unedotamps/cinevibe-backend?logo=docker&label=backend)](https://hub.docker.com/r/unedotamps/cinevibe-backend)
[![Docker Hub frontend](https://img.shields.io/docker/pulls/unedotamps/cinevibe-frontend?logo=docker&label=frontend)](https://hub.docker.com/r/unedotamps/cinevibe-frontend)

Cinevibe is a voice-based social club for cinephiles. Each room is a live audio conversation anchored to a film: a master opens the room, speakers talk, and listeners raise a hand to speak.

## Run the app

You need Go 1.24+, Node.js 20+, Docker, and the [Infisical CLI](https://infisical.com/docs/cli/overview) logged in to the project's `dev` environment.

```bash
make infra-up        # start Postgres, Redis, and LiveKit
make dev-backend     # backend on :8999, migrations run on boot
```

```bash
cd frontend
npm install
npm run dev          # frontend on :3000
```

`make dev` runs the backend and frontend together. `make compose-up` runs the whole stack in Docker.

Postgres listens on `localhost:5432` (user `cinevibe`, password `cinevibe`, database `cinevibe`):

```bash
psql postgres://cinevibe:cinevibe@localhost:5432/cinevibe
```

## Configuration

Every variable lives in the Infisical `dev` environment. `.env.example` documents the full list.

| Variables                                                         | What they do                                                                                                                                                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URL` | Google sign-in                                                                                                                                                               |
| `DATABASE_URL`                                                    | Postgres DSN. Migrations run at startup.                                                                                                                                     |
| `REDIS_ADDR`, `REDIS_PASSWORD`                                    | Chat history store. History is deleted when the room closes; a 24-hour expiry sweeps abandoned rooms.                                                                        |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`                           | LiveKit credentials. The compose service and the backend read the same pair, so the tokens the backend mints are always accepted. The secret must be at least 32 characters. |
| `NEXT_PUBLIC_LIVEKIT_URL`                                         | `ws://localhost:7880` locally. Set it to the `wss://` URL of [LiveKit Cloud](https://livekit.io) in production.                                                              |
| `TMDB_API_KEY`                                                    | Movie search. Used by the backend proxy only, never sent to the browser.                                                                                                     |

## Tests

Both suites run against their own containers and a stub for Google and TMDB, so nothing touches your dev data or the network.

```bash
make test-integration   # router in-process, Postgres on :5433, Redis on :6380
make test-e2e           # full stack on :8998, torn down after the run
```

The integration tests cover login, the room lifecycle and its join gates, WebSocket roles, chat delivery and history, and movie search. They also pin the HTTP boundary: CORS, the exact 404 text, the trailing-slash redirect, and the 401 shape. The e2e tests hit the real HTTP and WebSocket surface with the backend running in Docker.

## Repository layout

```
backend/
  cmd/server/           # entrypoint
  config/               # env-driven config
  internal/api/         # routes, middleware, websocket
  internal/store/       # Postgres store, embedded migrations, Redis chat store
  internal/oauth/       # Google OAuth
  internal/tmdb/        # movie search proxy
  internal/webrtc/      # LiveKit tokens
frontend/app/           # Next.js routes, components, and lib
docs/schema.mmd         # storage layout
docker-compose.yml      # dev stack
docker-compose.e2e.yml  # isolated test stack
Makefile
.env.example            # every config variable
```

## Stack

| Layer        | Tech                                                                                |
| ------------ | ----------------------------------------------------------------------------------- |
| Frontend     | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Motion, livekit-client |
| <<<<<<< HEAD |
| Backend      | Go 1.24, chi, gorilla/websocket, pgx/v5, golang-migrate/v4, livekit/protocol        |
| Storage      | PostgreSQL 17                                                                       |
| WebRTC       | LiveKit                                                                             |
| Auth         | Google OAuth 2.0                                                                    |
| Movies       | TMDB, proxied by the backend                                                        |
| =======      |
| Backend      | Go 1.24, chi, gorilla/websocket, pgx/v5, golang-migrate/v4, livekit/protocol        |
| Storage      | PostgreSQL 17                                                                       |
| Chat         | Redis 8.6, deleted when the room closes                                             |
| WebRTC       | LiveKit                                                                             |
| Auth         | Google OAuth 2.0                                                                    |
| Movies       | TMDB, proxied by the backend                                                        |

> > > > > > > 6940032 (docs: document the chat store)
