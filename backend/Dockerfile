FROM golang:1.24-alpine AS builder

WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /api ./cmd/server

FROM alpine:3.21
RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY --from=builder /api /api
COPY --from=builder /app/internal/store/postgres/migrations /app/internal/store/postgres/migrations
EXPOSE 8999
CMD ["/api"]
