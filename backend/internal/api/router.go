package api

import (
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api/handlers"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/api/websocket"
	"github.com/nedo/cine-vibe-backend/internal/oauth"
	"github.com/nedo/cine-vibe-backend/internal/rooms"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
	"github.com/nedo/cine-vibe-backend/internal/tmdb"
	"github.com/nedo/cine-vibe-backend/internal/webrtc"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
)

func SetupRouter(cfg *config.Config, pg *postgres.Store, rd *redis.Store) http.Handler {
	r := chi.NewRouter()

	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(middleware.CORS(middleware.CORSConfig{
		AllowOrigins:     []string{cfg.FrontendURL, "http://localhost:3000"},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))
	r.Use(redirectTrailingSlash)

	authMW := middleware.NewAuthMiddleware(pg.Sessions)
	rateLimiter := middleware.NewRateLimiter(pg.Pool)

	lk := webrtc.NewLiveKitService(cfg.LiveKit)

	roomCloser := rooms.NewCloser(pg, rd.Chat)
	wsHandler := websocket.NewWSHandler(pg, rd, roomCloser)

	googleProvider := oauth.NewGoogleProvider(oauth.Config{
		ClientID:     cfg.OAuth.Google.ClientID,
		ClientSecret: cfg.OAuth.Google.ClientSecret,
		RedirectURL:  cfg.OAuth.Google.RedirectURL,
		AuthURL:      cfg.OAuth.Google.AuthURL,
		TokenURL:     cfg.OAuth.Google.TokenURL,
		UserInfoURL:  cfg.OAuth.Google.UserInfoURL,
	})
	authHandler := handlers.NewAuthHandler(cfg, pg, googleProvider)
	roomHandler := handlers.NewRoomHandler(cfg, pg, rd.Chat, lk, roomCloser, wsHandler)
	movieHandler := handlers.NewMovieHandler(tmdb.NewClient(cfg.TMDB.APIKey, cfg.TMDB.BaseURL))

	notFound := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte("404 page not found"))
	})
	r.NotFound(notFound)
	r.MethodNotAllowed(notFound)

	r.Route("/api", func(api chi.Router) {
		api.Get("/health", func(w http.ResponseWriter, r *http.Request) {
			httpx.WriteJSON(w, http.StatusOK, map[string]any{"status": "ok"})
		})

		api.Get("/auth/google", authHandler.LoginGoogle)
		api.Get("/auth/google/callback", authHandler.GoogleCallback)

		api.Group(func(protected chi.Router) {
			protected.Use(authMW.Required())

			protected.Post("/auth/refresh", authHandler.RefreshToken)
			protected.Post("/auth/logout", authHandler.Logout)
			protected.Get("/users/me", authHandler.Me)
			protected.With(rateLimiter.Limit(30, time.Minute)).Get("/movies/search", movieHandler.Search)

			protected.Get("/rooms", roomHandler.List)
			protected.Get("/rooms/mine", roomHandler.MyRooms)
			protected.With(rateLimiter.Limit(10, time.Minute)).Post("/rooms", roomHandler.Create)
			protected.Get("/rooms/{id}", roomHandler.Get)
			protected.Post("/rooms/{id}/join", roomHandler.Join)
			protected.Post("/rooms/{id}/leave", roomHandler.Leave)
			protected.Get("/rooms/{id}/chat", roomHandler.ChatHistory)
			protected.Patch("/rooms/{id}/mode", roomHandler.SetMode)
			protected.Patch("/rooms/{id}/lock", roomHandler.SetLock)
			protected.Post("/rooms/{id}/close", roomHandler.Close)
		})
	})

	r.With(authMW.Required()).Get("/ws/room/{id}", wsHandler.HandleRoom)

	return r
}

func redirectTrailingSlash(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if p := r.URL.Path; len(p) > 1 && strings.HasSuffix(p, "/") {
			code := http.StatusMovedPermanently
			if r.Method != http.MethodGet && r.Method != http.MethodHead {
				code = http.StatusTemporaryRedirect
			}
			target := strings.TrimSuffix(p, "/")
			if r.URL.RawQuery != "" {
				target += "?" + r.URL.RawQuery
			}
			http.Redirect(w, r, target, code)
			return
		}
		next.ServeHTTP(w, r)
	})
}
