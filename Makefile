dev:
	make -j2 dev-frontend dev-backend

dev-frontend:
	direnv allow && cd frontend && npm run dev

dev-backend:
	direnv allow  && cd backend && go run cmd/server/main.go
