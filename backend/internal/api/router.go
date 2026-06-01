package api

import (
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api/handlers"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/api/websocket"
	"github.com/nedo/cine-vibe-backend/internal/oauth"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
	"github.com/nedo/cine-vibe-backend/internal/tmdb"
	"github.com/nedo/cine-vibe-backend/internal/webrtc"
)

func SetupRouter(cfg *config.Config, pg *postgres.Store, rd *redis.Store) *gin.Engine {
	r := gin.Default()

	r.Use(cors.New(cors.Config{
		AllowOrigins:     []string{cfg.FrontendURL, "http://localhost:3000"},
		AllowMethods:     []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization"},
		ExposeHeaders:    []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge:           12 * time.Hour,
	}))

	authMW := middleware.NewAuthMiddleware(rd.Sessions)
	rateLimiter := middleware.NewRateLimiter(rd.Client)

	lk := webrtc.NewLiveKitService(cfg.LiveKit)

	googleProvider := oauth.NewGoogleProvider(
		cfg.OAuth.Google.ClientID,
		cfg.OAuth.Google.ClientSecret,
		cfg.OAuth.Google.RedirectURL,
	)
	authHandler := handlers.NewAuthHandler(cfg, pg, rd, googleProvider)
	roomHandler := handlers.NewRoomHandler(cfg, pg, rd, lk)
	movieHandler := handlers.NewMovieHandler(tmdb.NewClient(cfg.TMDB.APIKey, cfg.TMDB.BaseURL))
	wsHandler := websocket.NewWSHandler(pg, rd)

	api := r.Group("/api")
	{
		api.GET("/health", func(c *gin.Context) {
			c.JSON(200, gin.H{"status": "ok"})
		})

		auth := api.Group("/auth")
		{
			auth.GET("/google", authHandler.LoginGoogle)
			auth.GET("/google/callback", authHandler.GoogleCallback)

			protected := auth.Group("")
			protected.Use(authMW.Required())
			{
				protected.POST("/refresh", authHandler.RefreshToken)
				protected.POST("/logout", authHandler.Logout)
			}
		}

		users := api.Group("/users")
		users.Use(authMW.Required())
		{
			users.GET("/me", authHandler.Me)
		}

		movies := api.Group("/movies")
		movies.Use(authMW.Required())
		{
			movies.GET("/search", rateLimiter.Limit(30, time.Minute), movieHandler.Search)
		}

		rooms := api.Group("/rooms")
		rooms.Use(authMW.Required())
		{
			rooms.GET("", roomHandler.List)
			rooms.GET("/mine", roomHandler.MyRooms)
			rooms.POST("", rateLimiter.Limit(10, time.Minute), roomHandler.Create)
			rooms.GET("/:id", roomHandler.Get)
			rooms.POST("/:id/join", roomHandler.Join)
			rooms.POST("/:id/leave", roomHandler.Leave)
			rooms.PATCH("/:id/mode", roomHandler.SetMode)
			rooms.PATCH("/:id/lock", roomHandler.SetLock)
			rooms.POST("/:id/close", roomHandler.Close)
		}
	}

	r.GET("/ws/room/:id", authMW.Required(), wsHandler.HandleRoom)

	return r
}
