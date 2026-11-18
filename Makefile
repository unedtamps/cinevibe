dev:
	make -j2 dev-frontend dev-backend

dev-frontend:
	cd frontend && infisical run --env=dev -- npm run dev

dev-backend:
	cd backend && infisical run --env=dev -- go run cmd/server/main.go

infra-up:
	infisical run --env=dev -- docker compose up -d redis livekit redisinsight

compose-up:
	infisical run --env=dev -- docker compose up -d

test-infra:
	docker compose -f docker-compose.e2e.yml up -d redis

test-integration: test-infra
	cd backend && TEST_REDIS_ADDR=127.0.0.1:6380 TEST_REDIS_DB=15 go test -tags=integration ./integration -count=1 -v

test-e2e:
	docker compose -f docker-compose.e2e.yml up -d --build
	cd backend && E2E_BASE_URL=http://localhost:8998 go test -tags=e2e ./e2e -count=1 -v; status=$$?; cd .. && docker compose -f docker-compose.e2e.yml down -v; exit $$status
