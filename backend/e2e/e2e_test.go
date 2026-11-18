//go:build e2e

package e2e

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func TestHealth(t *testing.T) {
	e := newTestEnv(t)

	status, body := e.request(http.MethodGet, "/api/health", "", nil)
	if status != http.StatusOK {
		t.Fatalf("health = %d, want 200, body: %s", status, body)
	}
}

func TestLoginAndProfile(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	status, body := e.request(http.MethodGet, "/api/users/me", token, nil)
	if status != http.StatusOK {
		t.Fatalf("me = %d, want 200, body: %s", status, body)
	}
	var response struct {
		User struct {
			Email       string `json:"email"`
			DisplayName string `json:"display_name"`
		} `json:"user"`
	}
	if err := json.Unmarshal(body, &response); err != nil {
		t.Fatalf("decode me: %v", err)
	}
	if response.User.Email != "e2e@test.local" || response.User.DisplayName != "E2E User" {
		t.Errorf("user = %+v, want the stub Google user", response.User)
	}
}

func TestRoomLifecycleOverTheWire(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	status, body := e.request(http.MethodPost, "/api/rooms", token, map[string]any{
		"title":     "e2e-room",
		"tags":      []string{"#e2e"},
		"room_mode": "open",
		"movies": []map[string]any{{
			"tmdb_id": 7, "title": "E2E Movie", "poster_path": "/e2e.jpg",
			"release_date": "2024-01-01", "genre_ids": []int{28},
		}},
	})
	if status != http.StatusCreated {
		t.Fatalf("create room = %d, want 201, body: %s", status, body)
	}
	var created struct {
		Room struct {
			ID string `json:"id"`
		} `json:"room"`
	}
	if err := json.Unmarshal(body, &created); err != nil {
		t.Fatalf("decode create: %v", err)
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+created.Room.ID+"/join", token, nil)
	if status != http.StatusOK {
		t.Fatalf("join = %d, want 200, body: %s", status, body)
	}

	wsURL := "ws" + strings.TrimPrefix(e.base, "http") + "/ws/room/" + created.Room.ID + "?token=" + token
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("dial ws: %v", err)
	}
	defer conn.Close()

	if err := conn.SetReadDeadline(time.Now().Add(5 * time.Second)); err != nil {
		t.Fatalf("set deadline: %v", err)
	}
	_, message, err := conn.ReadMessage()
	if err != nil {
		t.Fatalf("read ws: %v", err)
	}
	var wsMessage struct {
		Type  string `json:"type"`
		State struct {
			Room struct {
				ID string `json:"id"`
			} `json:"room"`
		} `json:"state"`
	}
	if err := json.Unmarshal(message, &wsMessage); err != nil {
		t.Fatalf("decode ws: %v", err)
	}
	if wsMessage.Type != "room_state" || wsMessage.State.Room.ID != created.Room.ID {
		t.Errorf("first ws message = %+v, want room_state for %s", wsMessage, created.Room.ID)
	}

	status, body = e.request(http.MethodGet, "/api/rooms?search=e2e-room", token, nil)
	if status != http.StatusOK {
		t.Fatalf("list = %d, want 200, body: %s", status, body)
	}
	var list struct {
		Total int `json:"total"`
	}
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if list.Total != 1 {
		t.Errorf("list total = %d, want 1", list.Total)
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+created.Room.ID+"/close", token, nil)
	if status != http.StatusOK {
		t.Fatalf("close = %d, want 200, body: %s", status, body)
	}

	status, body = e.request(http.MethodGet, "/api/rooms?search=e2e-room", token, nil)
	if status != http.StatusOK {
		t.Fatalf("list after close = %d, want 200, body: %s", status, body)
	}
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatalf("decode list after close: %v", err)
	}
	if list.Total != 0 {
		t.Errorf("list total after close = %d, want 0", list.Total)
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+created.Room.ID+"/join", token, nil)
	if status != http.StatusOK {
		t.Fatalf("master rejoin = %d, want 200, body: %s", status, body)
	}
}

func TestMovieSearch(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	status, body := e.request(http.MethodGet, "/api/movies/search?q=e2e", token, nil)
	if status != http.StatusOK {
		t.Fatalf("movie search = %d, want 200, body: %s", status, body)
	}
	var response struct {
		Movies []struct {
			Title string `json:"title"`
		} `json:"movies"`
	}
	if err := json.Unmarshal(body, &response); err != nil {
		t.Fatalf("decode movies: %v", err)
	}
	if len(response.Movies) != 1 || response.Movies[0].Title != "E2E Movie" {
		t.Errorf("movies = %+v, want the stub result", response.Movies)
	}
}

func TestUnauthorizedBoundary(t *testing.T) {
	e := newTestEnv(t)

	status, body := e.request(http.MethodGet, "/api/users/me", "", nil)
	if status != http.StatusUnauthorized {
		t.Fatalf("me without token = %d, want 401, body: %s", status, body)
	}
}
