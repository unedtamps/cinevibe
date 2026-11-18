//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
)

func TestLoginAndProfile(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	status, body := e.request(http.MethodGet, "/api/users/me", token, nil)
	if status != http.StatusOK {
		t.Fatalf("GET /api/users/me = %d, want 200, body: %s", status, body)
	}

	var response struct {
		User struct {
			ID          string `json:"id"`
			Email       string `json:"email"`
			DisplayName string `json:"display_name"`
			AvatarURL   string `json:"avatar_url"`
			Provider    string `json:"provider"`
		} `json:"user"`
	}
	if err := json.Unmarshal(body, &response); err != nil {
		t.Fatalf("decode me: %v", err)
	}

	if response.User.Email != "stub@test.local" {
		t.Errorf("email = %q, want stub@test.local", response.User.Email)
	}
	if response.User.DisplayName != "Stub User" {
		t.Errorf("display_name = %q, want Stub User", response.User.DisplayName)
	}
	if response.User.Provider != "google" {
		t.Errorf("provider = %q, want google", response.User.Provider)
	}
	if response.User.ID == "" {
		t.Error("user id is empty")
	}

	var userCount int64
	keys, err := e.rd.Client.Keys(context.Background(), "user:*").Result()
	if err != nil {
		t.Fatalf("list user keys: %v", err)
	}
	for _, key := range keys {
		if key == "user:email:stub@test.local" || key == "user:provider:google:stub-google-user" {
			continue
		}
		if key == "user:"+response.User.ID {
			userCount++
		}
	}
	if userCount != 1 {
		t.Errorf("stored user records = %d, want 1", userCount)
	}

	// Logging in again with the same provider account must reuse the user.
	secondToken := e.login()
	status, body = e.request(http.MethodGet, "/api/users/me", secondToken, nil)
	if status != http.StatusOK {
		t.Fatalf("second login GET /api/users/me = %d, body: %s", status, body)
	}
	var second struct {
		User struct {
			ID string `json:"id"`
		} `json:"user"`
	}
	if err := json.Unmarshal(body, &second); err != nil {
		t.Fatalf("decode second me: %v", err)
	}
	if second.User.ID != response.User.ID {
		t.Errorf("second login user id = %q, want %q", second.User.ID, response.User.ID)
	}
}

func TestLogoutInvalidatesSession(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	status, _ := e.request(http.MethodPost, "/api/auth/logout", token, nil)
	if status != http.StatusOK {
		t.Fatalf("logout = %d, want 200", status)
	}

	status, body := e.request(http.MethodGet, "/api/users/me", token, nil)
	if status != http.StatusUnauthorized {
		t.Fatalf("GET /api/users/me after logout = %d, want 401, body: %s", status, body)
	}
}
