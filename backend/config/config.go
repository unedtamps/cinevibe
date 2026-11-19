package config

import (
	"os"
	"time"
)

type Config struct {
	Port        string
	Env         string
	DatabaseDSN string
	Redis       RedisConfig
	JWT         JWTConfig
	LiveKit     LiveKitConfig
	OAuth       OAuthConfig
	FrontendURL string
	TMDB        TMDBConfig
}

type RedisConfig struct {
	Addr     string
	Password string
}

type TMDBConfig struct {
	APIKey  string
	BaseURL string
}

type JWTConfig struct {
	Secret    string
	AccessTTL time.Duration
}

type LiveKitConfig struct {
	Host      string
	APIKey    string
	APISecret string
}

type OAuthConfig struct {
	Google OAuthProviderConfig
}

type OAuthProviderConfig struct {
	ClientID     string
	ClientSecret string
	RedirectURL  string
	AuthURL      string
	TokenURL     string
	UserInfoURL  string
}

func Load() *Config {
	ttl, _ := time.ParseDuration(getEnv("JWT_ACCESS_TTL", "24h"))

	return &Config{
		Port:        getEnv("BACKEND_PORT", "8080"),
		Env:         getEnv("ENV", "development"),
		DatabaseDSN: getEnv("DATABASE_URL", "postgres://cinevibe:cinevibe@localhost:5432/cinevibe?sslmode=disable"),
		Redis: RedisConfig{
			Addr:     getEnv("REDIS_ADDR", "localhost:6379"),
			Password: getEnv("REDIS_PASSWORD", ""),
		},
		JWT: JWTConfig{
			Secret:    getEnv("JWT_SECRET", "change-me"),
			AccessTTL: ttl,
		},
		LiveKit: LiveKitConfig{
			Host:      getEnv("LIVEKIT_HOST", "http://localhost:7880"),
			APIKey:    getEnv("LIVEKIT_API_KEY", "dev_key"),
			APISecret: getEnv("LIVEKIT_API_SECRET", "dev_secret"),
		},
		OAuth: OAuthConfig{
			Google: OAuthProviderConfig{
				ClientID:     getEnv("GOOGLE_CLIENT_ID", ""),
				ClientSecret: getEnv("GOOGLE_CLIENT_SECRET", ""),
				RedirectURL: getEnv(
					"GOOGLE_REDIRECT_URL",
					"http://localhost:8080/api/auth/google/callback",
				),
				AuthURL:     getEnv("GOOGLE_AUTH_URL", "https://accounts.google.com/o/oauth2/auth"),
				TokenURL:    getEnv("GOOGLE_TOKEN_URL", "https://oauth2.googleapis.com/token"),
				UserInfoURL: getEnv("GOOGLE_USERINFO_URL", "https://www.googleapis.com/oauth2/v2/userinfo"),
			},
		},
		FrontendURL: getEnv("FRONTEND_URL", "http://localhost:3000"),
		TMDB: TMDBConfig{
			APIKey:  getEnv("TMDB_API_KEY", ""),
			BaseURL: getEnv("TMDB_API_URL", "https://api.themoviedb.org/3"),
		},
	}
}

func (c *Config) IsDevelopment() bool {
	return c.Env == "development"
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
