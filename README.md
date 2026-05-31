# Cinevibe

Voice-based social club for cinephiles — real-time audio discussions about films.

## Structure

```
├── cine-vibe/          # Next.js 16 frontend
└── cine-vibe-backend/  # Go backend (Gin + WebSocket + LiveKit)
```

## Quick Start

### Dependencies

- **Go** 1.24+ and **Node.js** 18+
- **PostgreSQL** 17 and **Redis** 8 (via Docker or local)

### Infrastructure

```bash
cd cine-vibe-backend
docker-compose up -d postgres redis   # start DB + cache
```

### Backend

```bash
cd cine-vibe-backend
direnv allow               # load .env automatically
make run                   # start on :8999
```

### Frontend

```bash
cd cine-vibe
cp .env.example .env.local # configure API/LiveKit URLs
npm install
npm run dev                # start on :3000
```

## Auth

OAuth login via Google. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URL` in `cine-vibe-backend/.env`.

## Voice (WebRTC)

Uses [LiveKit Cloud](https://livekit.io). Set `NEXT_PUBLIC_LIVEKIT_URL` in the frontend `.env.local` and `LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET` in the backend `.env`.

## Makefile (backend)

| Target | Description |
|--------|-------------|
| `make run` | Start server (loads .env) |
| `make build` | Build binary to `bin/api` |
| `make deps` | Download + tidy Go modules |
| `make lint` | `go vet ./...` |
| `make test` | `go test ./...` |
| `make clean` | Remove `bin/` |

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Motion |
| Backend | Go 1.24, Gin, gorilla/websocket, pgx, go-redis |
| Database | PostgreSQL 17 |
| Cache | Redis 8 |
| WebRTC | LiveKit Cloud |
| Auth | Google OAuth 2.0 |
