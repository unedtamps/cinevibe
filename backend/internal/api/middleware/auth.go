package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
)

type AuthMiddleware struct {
	sessions *postgres.SessionStore
}

func NewAuthMiddleware(sessions *postgres.SessionStore) *AuthMiddleware {
	return &AuthMiddleware{sessions: sessions}
}

func (m *AuthMiddleware) Required() func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			auth := r.Header.Get("Authorization")
			if auth == "" || !strings.HasPrefix(auth, "Bearer ") {
				if queryToken := r.URL.Query().Get("token"); queryToken != "" {
					auth = "Bearer " + queryToken
				}
			}

			token := strings.TrimPrefix(auth, "Bearer ")
			if token == "" {
				writeUnauthorized(w, "Missing or invalid Authorization header")
				return
			}

			user, err := m.sessions.Get(r.Context(), token)
			if err != nil {
				writeUnauthorized(w, err.Error())
				return
			}

			ctx := context.WithValue(r.Context(), userKey, user)
			ctx = context.WithValue(ctx, tokenKey, token)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func writeUnauthorized(w http.ResponseWriter, message string) {
	httpx.WriteJSON(w, http.StatusUnauthorized, models.ErrorResponse{
		Error:   "unauthorized",
		Message: message,
	})
}

type contextKey int

const (
	userKey contextKey = iota
	tokenKey
)

func UserFrom(r *http.Request) *models.User {
	if u, ok := r.Context().Value(userKey).(*models.User); ok {
		return u
	}
	return nil
}

func TokenFrom(r *http.Request) string {
	if t, ok := r.Context().Value(tokenKey).(string); ok {
		return t
	}
	return ""
}
