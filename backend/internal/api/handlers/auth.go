package handlers

import (
	"encoding/base64"
	"encoding/json"
	"log"
	"net/http"

	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/oauth"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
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

func (h *AuthHandler) LoginGoogle(w http.ResponseWriter, r *http.Request) {
	state := h.generateState("google")
	url := h.google.AuthCodeURL(state)
	http.Redirect(w, r, url, http.StatusTemporaryRedirect)
}

func (h *AuthHandler) GoogleCallback(w http.ResponseWriter, r *http.Request) {
	code := r.URL.Query().Get("code")
	if code == "" {
		http.Redirect(w, r, h.cfg.FrontendURL+"/login?error=no_code", http.StatusTemporaryRedirect)
		return
	}

	userInfo, err := h.google.Exchange(r.Context(), code)
	if err != nil {
		http.Redirect(w, r, h.cfg.FrontendURL+"/login?error=exchange_failed", http.StatusTemporaryRedirect)
		return
	}

	h.handleOAuthUser(w, r, userInfo)
}

func (h *AuthHandler) handleOAuthUser(w http.ResponseWriter, r *http.Request, userInfo *oauth.UserInfo) {
	ctx := r.Context()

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
			http.Redirect(w, r, h.cfg.FrontendURL+"/login?error=user_create_failed", http.StatusTemporaryRedirect)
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
		http.Redirect(w, r, h.cfg.FrontendURL+"/login?error=session_error", http.StatusTemporaryRedirect)
		return
	}

	http.Redirect(w, r, h.cfg.FrontendURL+"/login?token="+token, http.StatusTemporaryRedirect)
}

func (h *AuthHandler) RefreshToken(w http.ResponseWriter, r *http.Request) {
	token := middleware.TokenFrom(r)
	user := middleware.UserFrom(r)

	if err := h.rd.Sessions.Set(r.Context(), token, user, h.cfg.JWT.AccessTTL); err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "session_error"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, models.AuthResponse{Token: token, User: *user})
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	token := middleware.TokenFrom(r)
	h.rd.Sessions.Delete(r.Context(), token)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"message": "logged out"})
}

func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	user := middleware.UserFrom(r)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"user": user})
}

func (h *AuthHandler) generateState(provider string) string {
	nonce := uuid.New().String()
	s := oauthState{Provider: provider, Nonce: nonce}
	data, _ := json.Marshal(s)
	return base64.URLEncoding.EncodeToString(data)
}
