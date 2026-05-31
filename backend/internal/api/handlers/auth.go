package handlers

import (
	"encoding/base64"
	"encoding/json"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/oauth"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
)

type AuthHandler struct {
	cfg    *config.Config
	pg     *postgres.Store
	rd     *redis.Store
	google *oauth.GoogleProvider
}

func NewAuthHandler(
	cfg *config.Config,
	pg *postgres.Store,
	rd *redis.Store,
	google *oauth.GoogleProvider,
) *AuthHandler {
	return &AuthHandler{cfg: cfg, pg: pg, rd: rd, google: google}
}

type oauthState struct {
	Provider string `json:"provider"`
	Nonce    string `json:"nonce"`
}

func (h *AuthHandler) LoginGoogle(c *gin.Context) {
	state := h.generateState("google")
	url := h.google.AuthCodeURL(state)
	c.Redirect(http.StatusTemporaryRedirect, url)
}

func (h *AuthHandler) GoogleCallback(c *gin.Context) {
	code := c.Query("code")
	if code == "" {
		c.Redirect(http.StatusTemporaryRedirect, h.cfg.FrontendURL+"/login?error=no_code")
		return
	}

	userInfo, err := h.google.Exchange(c.Request.Context(), code)
	if err != nil {
		c.Redirect(http.StatusTemporaryRedirect, h.cfg.FrontendURL+"/login?error=exchange_failed")
		return
	}

	h.handleOAuthUser(c, userInfo)
}

func (h *AuthHandler) handleOAuthUser(c *gin.Context, userInfo *oauth.UserInfo) {
	ctx := c.Request.Context()

	user, err := h.pg.Users.FindByProvider(ctx, userInfo.Provider, userInfo.ID)
	if err != nil {
		user = &models.User{
			Email:       userInfo.Email,
			DisplayName: userInfo.Name,
			AvatarURL:   userInfo.Avatar,
			Provider:    userInfo.Provider,
			ProviderID:  userInfo.ID,
		}
		if createErr := h.pg.Users.Create(ctx, user); createErr != nil {
			c.Redirect(
				http.StatusTemporaryRedirect,
				h.cfg.FrontendURL+"/login?error=user_create_failed",
			)
			return
		}
	} else if user.DisplayName != userInfo.Name || user.AvatarURL != userInfo.Avatar {
		user.DisplayName = userInfo.Name
		user.AvatarURL = userInfo.Avatar
		if updateErr := h.pg.Users.Update(ctx, user); updateErr != nil {
			log.Printf("Warning: failed to update user profile: %v", updateErr)
		}
	}

	token := uuid.New().String()
	if err := h.rd.Sessions.Set(ctx, token, user, h.cfg.JWT.AccessTTL); err != nil {
		c.Redirect(http.StatusTemporaryRedirect, h.cfg.FrontendURL+"/login?error=session_error")
		return
	}

	c.Redirect(http.StatusTemporaryRedirect, h.cfg.FrontendURL+"/login?token="+token)
}

func (h *AuthHandler) RefreshToken(c *gin.Context) {
	token := middleware.GetToken(c)
	user := middleware.GetUser(c)

	if err := h.rd.Sessions.Set(c.Request.Context(), token, user, h.cfg.JWT.AccessTTL); err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "session_error"})
		return
	}

	c.JSON(http.StatusOK, models.AuthResponse{Token: token, User: *user})
}

func (h *AuthHandler) Logout(c *gin.Context) {
	token := middleware.GetToken(c)
	h.rd.Sessions.Delete(c.Request.Context(), token)
	c.JSON(http.StatusOK, gin.H{"message": "logged out"})
}

func (h *AuthHandler) Me(c *gin.Context) {
	user := middleware.GetUser(c)
	c.JSON(http.StatusOK, gin.H{"user": user})
}

func (h *AuthHandler) generateState(provider string) string {
	nonce := uuid.New().String()
	s := oauthState{Provider: provider, Nonce: nonce}
	data, _ := json.Marshal(s)
	return base64.URLEncoding.EncodeToString(data)
}

func (h *AuthHandler) OAuthStateCookie() string {
	return "oauth_state"
}

func init() {
	_ = time.Now
}
