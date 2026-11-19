package middleware

import (
	"net"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
)

type RateLimiter struct {
	pool *pgxpool.Pool
}

func NewRateLimiter(pool *pgxpool.Pool) *RateLimiter {
	return &RateLimiter{pool: pool}
}

// Limit keeps the old fixed-window semantics: every hit upserts the bucket,
// a lapsed window resets the count to 1, and any database error fails open.
func (rl *RateLimiter) Limit(requests int, window time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			host, _, err := net.SplitHostPort(r.RemoteAddr)
			if err != nil {
				host = r.RemoteAddr
			}

			bucket := "ratelimit:" + host + ":" + r.URL.Path
			expires := time.Now().Add(window)

			var count int64
			err = rl.pool.QueryRow(r.Context(),
				`INSERT INTO rate_limits (bucket, count, expires_at)
				 VALUES ($1, 1, $2)
				 ON CONFLICT (bucket) DO UPDATE SET
				   count = CASE WHEN rate_limits.expires_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
				   expires_at = CASE WHEN rate_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE rate_limits.expires_at END
				 RETURNING count`,
				bucket, expires,
			).Scan(&count)
			if err != nil {
				next.ServeHTTP(w, r)
				return
			}

			if count > int64(requests) {
				httpx.WriteJSON(w, http.StatusTooManyRequests, models.ErrorResponse{
					Error:   "rate_limited",
					Message: "Too many requests, please try again later",
				})
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
