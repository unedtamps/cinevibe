dev:
	make -j2 dev-frontend dev-backend

dev-frontend:
	cd frontend && infisical run --env=dev -- npm run dev

dev-backend:
	cd backend && infisical run --env=dev -- go run cmd/server/main.go

infra-up:
	infisical run --env=dev -- docker compose up -d postgres redis livekit

compose-up:
	infisical run --env=dev -- docker compose up -d
