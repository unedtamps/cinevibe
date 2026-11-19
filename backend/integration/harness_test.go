//go:build integration

package integration

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
)

var (
	testDatabaseURL = envOr("TEST_DATABASE_URL", "postgres://cinevibe:cinevibe@127.0.0.1:5433/cinevibe_test?sslmode=disable")
	testRedisAddr   = envOr("TEST_REDIS_ADDR", "127.0.0.1:6380")
)

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func TestMain(m *testing.M) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := postgres.RunMigrations(testDatabaseURL); err != nil {
		fmt.Fprintf(os.Stderr, "integration tests need PostgreSQL at %s, start it with: make test-infra\n%v\n", testDatabaseURL, err)
		os.Exit(1)
	}

	pg, err := postgres.New(ctx, testDatabaseURL)
	if err != nil {
		fmt.Fprintf(os.Stderr, "connect test postgres: %v\n", err)
		os.Exit(1)
	}
	if err := pg.TruncateAll(ctx); err != nil {
		fmt.Fprintf(os.Stderr, "truncate test tables: %v\n", err)
		os.Exit(1)
	}
	pg.Close()

	rd, err := redis.New(ctx, testRedisAddr, "")
	if err != nil {
		fmt.Fprintf(os.Stderr, "integration tests need Redis at %s, start it with: make test-infra\n%v\n", testRedisAddr, err)
		os.Exit(1)
	}
	if err := rd.FlushDB(ctx); err != nil {
		fmt.Fprintf(os.Stderr, "flush test redis: %v\n", err)
		os.Exit(1)
	}
	rd.Close()

	os.Exit(m.Run())
}

type testEnv struct {
	t      *testing.T
	cfg    *config.Config
	pg     *postgres.Store
	rd     *redis.Store
	server *httptest.Server
	client *http.Client
}

func newTestEnv(t *testing.T) *testEnv {
	t.Helper()

	googleStub := newGoogleStub(t)
	tmdbStub := newTMDBStub(t)

	var handler http.Handler
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		handler.ServeHTTP(w, r)
	}))
	t.Cleanup(server.Close)

	cfg := &config.Config{
		Port:        "0",
		Env:         "test",
		DatabaseDSN: testDatabaseURL,
		Redis: config.RedisConfig{
			Addr: testRedisAddr,
		},
		JWT: config.JWTConfig{
			Secret:    "integration-secret",
			AccessTTL: time.Hour,
		},
		LiveKit: config.LiveKitConfig{
			APIKey:    "devkey",
			APISecret: "devsecret_devsecret_devsecret_devsecret",
		},
		OAuth: config.OAuthConfig{Google: config.OAuthProviderConfig{
			ClientID:     "integration-client",
			ClientSecret: "integration-secret",
			RedirectURL:  server.URL + "/api/auth/google/callback",
			AuthURL:      googleStub.URL + "/auth",
			TokenURL:     googleStub.URL + "/token",
			UserInfoURL:  googleStub.URL + "/userinfo",
		}},
		FrontendURL: "http://localhost:3000",
		TMDB: config.TMDBConfig{
			APIKey:  "integration-tmdb-key",
			BaseURL: tmdbStub.URL + "/tmdb",
		},
	}

	pg, err := postgres.New(context.Background(), cfg.DatabaseDSN)
	if err != nil {
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(func() { pg.Close() })

	// Rate limits are infrastructure state, not domain data: give every test a
	// clean window so test order and run frequency cannot trip production limits.
	if _, err := pg.Pool.Exec(context.Background(), "DELETE FROM rate_limits"); err != nil {
		t.Fatalf("reset rate limits: %v", err)
	}

	rd, err := redis.New(context.Background(), cfg.Redis.Addr, cfg.Redis.Password)
	if err != nil {
		t.Fatalf("connect test redis: %v", err)
	}
	t.Cleanup(func() { rd.Close() })

	handler = api.SetupRouter(cfg, pg, rd)

	client := &http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	return &testEnv{
		t:      t,
		cfg:    cfg,
		pg:     pg,
		rd:     rd,
		server: server,
		client: client,
	}
}

func (e *testEnv) request(method, path, token string, body any) (int, []byte) {
	status, _, data := e.requestFull(method, path, token, body, nil)
	return status, data
}

func (e *testEnv) requestFull(method, path, token string, body any, headers map[string]string) (int, http.Header, []byte) {
	e.t.Helper()

	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			e.t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(data)
	}

	req, err := http.NewRequest(method, e.server.URL+path, reader)
	if err != nil {
		e.t.Fatalf("build request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for key, value := range headers {
		req.Header.Set(key, value)
	}

	res, err := e.client.Do(req)
	if err != nil {
		e.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer res.Body.Close()

	data, err := io.ReadAll(res.Body)
	if err != nil {
		e.t.Fatalf("read body: %v", err)
	}
	return res.StatusCode, res.Header, data
}

func (e *testEnv) getLocation(method, rawURL string) string {
	e.t.Helper()

	req, err := http.NewRequest(method, rawURL, nil)
	if err != nil {
		e.t.Fatalf("build request: %v", err)
	}
	res, err := e.client.Do(req)
	if err != nil {
		e.t.Fatalf("%s %s: %v", method, rawURL, err)
	}
	defer res.Body.Close()

	if res.StatusCode < 300 || res.StatusCode > 399 {
		body, _ := io.ReadAll(res.Body)
		e.t.Fatalf("expected redirect from %s, got %d: %s", rawURL, res.StatusCode, body)
	}
	location := res.Header.Get("Location")
	if location == "" {
		e.t.Fatalf("redirect from %s has no Location", rawURL)
	}
	return location
}

func (e *testEnv) login() string {
	return e.loginAs("one")
}

func (e *testEnv) loginAs(user string) string {
	e.t.Helper()

	authURL := e.getLocation(http.MethodGet, e.server.URL+"/api/auth/google")
	if user != "one" {
		authURL += "&user=" + url.QueryEscape(user)
	}
	callbackURL := e.getLocation(http.MethodGet, authURL)
	loginURL := e.getLocation(http.MethodGet, callbackURL)

	parsed, err := url.Parse(loginURL)
	if err != nil {
		e.t.Fatalf("parse login redirect: %v", err)
	}
	token := parsed.Query().Get("token")
	if token == "" {
		e.t.Fatalf("login redirect has no token: %s", loginURL)
	}
	return token
}

func (e *testEnv) userID(token string) string {
	e.t.Helper()

	status, body := e.request(http.MethodGet, "/api/users/me", token, nil)
	if status != http.StatusOK {
		e.t.Fatalf("GET /api/users/me = %d, body: %s", status, body)
	}
	var response struct {
		User struct {
			ID string `json:"id"`
		} `json:"user"`
	}
	if err := json.Unmarshal(body, &response); err != nil {
		e.t.Fatalf("decode me: %v", err)
	}
	return response.User.ID
}

func newGoogleStub(t *testing.T) *httptest.Server {
	t.Helper()

	mux := http.NewServeMux()
	mux.HandleFunc("/auth", func(w http.ResponseWriter, r *http.Request) {
		redirectURI := r.URL.Query().Get("redirect_uri")
		state := r.URL.Query().Get("state")
		code := "code-one"
		if r.URL.Query().Get("user") == "two" {
			code = "code-two"
		}
		http.Redirect(w, r, redirectURI+"?code="+code+"&state="+url.QueryEscape(state), http.StatusFound)
	})
	mux.HandleFunc("/token", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"access_token": "token-" + r.FormValue("code"),
			"token_type":   "Bearer",
			"expires_in":   3600,
		})
	})
	mux.HandleFunc("/userinfo", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if strings.Contains(r.Header.Get("Authorization"), "token-code-two") {
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "stub-google-user-two", "email": "stub2@test.local", "name": "Stub Two", "picture": "",
			})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"id": "stub-google-user", "email": "stub@test.local", "name": "Stub User", "picture": "https://example.com/stub.png",
		})
	})

	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return server
}

func newTMDBStub(t *testing.T) *httptest.Server {
	t.Helper()

	mux := http.NewServeMux()
	mux.HandleFunc("/tmdb/search/movie", func(w http.ResponseWriter, r *http.Request) {
		if strings.TrimSpace(r.URL.Query().Get("query")) == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"results":[{"id":42,"title":"Stub Movie","poster_path":"/stub.jpg","release_date":"2024-01-01","genre_ids":[28],"overview":"stub overview","vote_average":7.5}]}`))
	})

	server := httptest.NewServer(mux)
	t.Cleanup(server.Close)
	return server
}
