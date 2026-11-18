//go:build e2e

package e2e

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"testing"
	"time"
)

func baseURL() string {
	if v := os.Getenv("E2E_BASE_URL"); v != "" {
		return v
	}
	return "http://localhost:8998"
}

type testEnv struct {
	t      *testing.T
	base   string
	client *http.Client
}

func newTestEnv(t *testing.T) *testEnv {
	t.Helper()

	client := &http.Client{
		Timeout: 10 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	env := &testEnv{t: t, base: baseURL(), client: client}

	deadline := time.Now().Add(60 * time.Second)
	for {
		res, err := env.client.Get(env.base + "/api/health")
		if err == nil {
			_, _ = io.Copy(io.Discard, res.Body)
			res.Body.Close()
			if res.StatusCode == http.StatusOK {
				break
			}
		}
		if time.Now().After(deadline) {
			t.Fatalf("e2e stack not healthy at %s: %v", env.base, err)
		}
		time.Sleep(time.Second)
	}
	return env
}

func (e *testEnv) request(method, path, token string, body any) (int, []byte) {
	e.t.Helper()

	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			e.t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(data)
	}

	req, err := http.NewRequest(method, e.base+path, reader)
	if err != nil {
		e.t.Fatalf("build request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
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
	return res.StatusCode, data
}

func (e *testEnv) getLocation(rawURL string) string {
	e.t.Helper()

	res, err := e.client.Get(rawURL)
	if err != nil {
		e.t.Fatalf("GET %s: %v", rawURL, err)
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
	e.t.Helper()

	authURL := e.getLocation(e.base + "/api/auth/google")
	callbackURL := e.getLocation(authURL)
	loginURL := e.getLocation(callbackURL)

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
