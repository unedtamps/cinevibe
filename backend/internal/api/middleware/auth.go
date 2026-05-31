package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
)

type AuthMiddleware struct {
	sessions *redis.SessionStore
}

func NewAuthMiddleware(sessions *redis.SessionStore) *AuthMiddleware {
	return &AuthMiddleware{sessions: sessions}
}

func (m *AuthMiddleware) Required() gin.HandlerFunc {
	return func(c *gin.Context) {
		auth := c.GetHeader("Authorization")
		if auth == "" || !strings.HasPrefix(auth, "Bearer ") {
			queryToken := c.Query("token")
			if queryToken != "" {
				auth = "Bearer " + queryToken
			}
		}

		token := strings.TrimPrefix(auth, "Bearer ")
		if token == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, models.ErrorResponse{
				Error:   "unauthorized",
				Message: "Missing or invalid Authorization header",
			})
			return
		}

		user, err := m.sessions.Get(c.Request.Context(), token)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, models.ErrorResponse{
				Error:   "unauthorized",
				Message: err.Error(),
			})
			return
		}

		SetUser(c, user)
		SetToken(c, token)
		c.Next()
	}
}

func (m *AuthMiddleware) Optional() gin.HandlerFunc {
	return func(c *gin.Context) {
		auth := c.GetHeader("Authorization")
		if auth == "" || !strings.HasPrefix(auth, "Bearer ") {
			c.Next()
			return
		}

		token := strings.TrimPrefix(auth, "Bearer ")
		user, err := m.sessions.Get(c.Request.Context(), token)
		if err == nil {
			SetUser(c, user)
			SetToken(c, token)
		}
		c.Next()
	}
}

const (
	userKey  = "user"
	tokenKey = "token"
)

func SetUser(c *gin.Context, user *models.User) {
	c.Set(userKey, user)
}

func GetUser(c *gin.Context) *models.User {
	if u, exists := c.Get(userKey); exists {
		return u.(*models.User)
	}
	return nil
}

func SetToken(c *gin.Context, token string) {
	c.Set(tokenKey, token)
}

func GetToken(c *gin.Context) string {
	if t, exists := c.Get(tokenKey); exists {
		return t.(string)
	}
	return ""
}

func GetUserID(c *gin.Context) uuid.UUID {
	return GetUser(c).ID
}
