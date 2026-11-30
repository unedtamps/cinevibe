//go:build integration

package integration

import (
	"net/http"
	"strings"
	"testing"
)

func TestHealthShape(t *testing.T) {
	e := newTestEnv(t)

	status, body := e.request(http.MethodGet, "/api/health", "", nil)
	if status != http.StatusOK {
		t.Fatalf("health = %d, want 200, body: %s", status, body)
	}
	if string(body) != `{"status":"ok"}` {
		t.Errorf("health body = %s, want {\"status\":\"ok\"}", body)
	}
}

func TestNotFoundBoundary(t *testing.T) {
	e := newTestEnv(t)

	status, headers, body := e.requestFull(http.MethodGet, "/api/nope", "", nil, nil)
	if status != http.StatusNotFound {
		t.Fatalf("unknown route = %d, want 404", status)
	}
	if ct := headers.Get("Content-Type"); ct != "text/plain" {
		t.Errorf("404 content-type = %q, want text/plain", ct)
	}
	if string(body) != "404 page not found" {
		t.Errorf("404 body = %q, want 404 page not found", body)
	}
}

func TestMethodNotAllowedBoundary(t *testing.T) {
	e := newTestEnv(t)

	status, _, body := e.requestFull(http.MethodPost, "/api/health", "", nil, nil)
	if status != http.StatusNotFound {
		t.Fatalf("wrong method = %d, want 404", status)
	}
	if string(body) != "404 page not found" {
		t.Errorf("wrong method body = %q, want 404 page not found", body)
	}
}

func TestTrailingSlashRedirect(t *testing.T) {
	e := newTestEnv(t)

	status, headers, _ := e.requestFull(http.MethodGet, "/api/rooms/", "", nil, nil)
	if status != http.StatusMovedPermanently {
		t.Fatalf("trailing slash = %d, want 301", status)
	}
	if location := headers.Get("Location"); location != "/api/rooms" {
		t.Errorf("trailing slash Location = %q, want /api/rooms", location)
	}
}

func TestCORSPreflight(t *testing.T) {
	e := newTestEnv(t)

	origin := "http://localhost:3434"
	status, headers, body := e.requestFull(http.MethodOptions, "/api/rooms", "", nil, map[string]string{
		"Origin":                         origin,
		"Access-Control-Request-Method":  "POST",
		"Access-Control-Request-Headers": "authorization,content-type",
	})
	if status != http.StatusNoContent {
		t.Fatalf("preflight = %d, want 204, body: %s", status, body)
	}
	if got := headers.Get("Access-Control-Allow-Origin"); got != origin {
		t.Errorf("allow-origin = %q, want %q", got, origin)
	}
	if got := headers.Get("Access-Control-Allow-Credentials"); got != "true" {
		t.Errorf("allow-credentials = %q, want true", got)
	}
	if got := headers.Get("Access-Control-Allow-Headers"); got != "Origin,Content-Type,Accept,Authorization" {
		t.Errorf("allow-headers = %q", got)
	}
	if got := headers.Get("Access-Control-Allow-Methods"); got != "GET,POST,PUT,PATCH,DELETE,OPTIONS" {
		t.Errorf("allow-methods = %q", got)
	}
	if got := headers.Get("Access-Control-Max-Age"); got != "43200" {
		t.Errorf("max-age = %q, want 43200", got)
	}
	vary := strings.Join(headers.Values("Vary"), ",")
	for _, want := range []string{"Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers"} {
		if !strings.Contains(vary, want) {
			t.Errorf("Vary = %q, missing %q", vary, want)
		}
	}
	if len(body) != 0 {
		t.Errorf("preflight body = %q, want empty", body)
	}
}

func TestCORSActualRequest(t *testing.T) {
	e := newTestEnv(t)

	origin := "http://localhost:3434"
	status, headers, _ := e.requestFull(http.MethodGet, "/api/health", "", nil, map[string]string{
		"Origin": origin,
	})
	if status != http.StatusOK {
		t.Fatalf("cors health = %d, want 200", status)
	}
	if got := headers.Get("Access-Control-Allow-Origin"); got != origin {
		t.Errorf("allow-origin = %q, want %q", got, origin)
	}
	if got := headers.Get("Access-Control-Allow-Credentials"); got != "true" {
		t.Errorf("allow-credentials = %q, want true", got)
	}
	if got := headers.Get("Access-Control-Expose-Headers"); got != "Content-Length" {
		t.Errorf("expose-headers = %q, want Content-Length", got)
	}
	if !strings.Contains(strings.Join(headers.Values("Vary"), ","), "Origin") {
		t.Errorf("Vary = %v, want Origin", headers.Values("Vary"))
	}
}

func TestCORSDisallowedOrigin(t *testing.T) {
	e := newTestEnv(t)

	for _, method := range []string{http.MethodOptions, http.MethodGet} {
		headers := map[string]string{"Origin": "https://evil.example"}
		if method == http.MethodOptions {
			headers["Access-Control-Request-Method"] = "GET"
		}
		status, responseHeaders, body := e.requestFull(method, "/api/rooms", "", nil, headers)
		if status != http.StatusForbidden {
			t.Errorf("%s disallowed origin = %d, want 403, body: %s", method, status, body)
		}
		if got := responseHeaders.Get("Access-Control-Allow-Origin"); got != "" {
			t.Errorf("%s disallowed origin allow-origin = %q, want empty", method, got)
		}
		if len(body) != 0 {
			t.Errorf("%s disallowed origin body = %q, want empty", method, body)
		}
	}
}

func TestUnauthorizedShape(t *testing.T) {
	e := newTestEnv(t)

	status, headers, body := e.requestFull(http.MethodGet, "/api/users/me", "", nil, nil)
	if status != http.StatusUnauthorized {
		t.Fatalf("me without token = %d, want 401", status)
	}
	if ct := headers.Get("Content-Type"); ct != "application/json; charset=utf-8" {
		t.Errorf("401 content-type = %q", ct)
	}
	if string(body) != `{"error":"unauthorized","message":"Missing or invalid Authorization header"}` {
		t.Errorf("401 body = %s", body)
	}
}
