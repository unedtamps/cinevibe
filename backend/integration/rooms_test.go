//go:build integration

package integration

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
)

type roomResponse struct {
	ID               string `json:"id"`
	CreatorName      string `json:"creator_name"`
	IsLive           bool   `json:"is_live"`
	IsLocked         bool   `json:"is_locked"`
	ParticipantCount int    `json:"participant_count"`
}

func (e *testEnv) createRoom(token, title string) roomResponse {
	e.t.Helper()

	status, body := e.request(http.MethodPost, "/api/rooms", token, map[string]any{
		"title":     title,
		"tags":      []string{"#test"},
		"room_mode": "open",
		"movies": []map[string]any{{
			"tmdb_id": 7, "title": "E2E Movie", "poster_path": "/e2e.jpg",
			"release_date": "2024-01-01", "genre_ids": []int{28},
		}},
	})
	if status != http.StatusCreated {
		e.t.Fatalf("create room = %d, want 201, body: %s", status, body)
	}

	var response struct {
		Room roomResponse `json:"room"`
	}
	if err := json.Unmarshal(body, &response); err != nil {
		e.t.Fatalf("decode room: %v", err)
	}
	return response.Room
}

func (e *testEnv) room(token, id string) roomResponse {
	e.t.Helper()

	status, body := e.request(http.MethodGet, "/api/rooms/"+id, token, nil)
	if status != http.StatusOK {
		e.t.Fatalf("get room = %d, want 200, body: %s", status, body)
	}
	var response struct {
		Room roomResponse `json:"room"`
	}
	if err := json.Unmarshal(body, &response); err != nil {
		e.t.Fatalf("decode room: %v", err)
	}
	return response.Room
}

func TestRoomLifecycle(t *testing.T) {
	e := newTestEnv(t)
	one := e.loginAs("one")
	two := e.loginAs("two")
	twoID := e.userID(two)

	room := e.createRoom(one, "lifecycle-room")
	if room.IsLive {
		t.Error("a newly created room must not be live")
	}
	if room.CreatorName != "Stub User" {
		t.Errorf("creator_name = %q, want Stub User", room.CreatorName)
	}

	status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil)
	if status != http.StatusForbidden {
		t.Fatalf("join closed room = %d, want 403, body: %s", status, body)
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", one, nil)
	if status != http.StatusOK {
		t.Fatalf("master join = %d, want 200, body: %s", status, body)
	}
	var joinResponse struct {
		LiveKitToken string `json:"livekit_token"`
	}
	if err := json.Unmarshal(body, &joinResponse); err != nil {
		t.Fatalf("decode join: %v", err)
	}
	if joinResponse.LiveKitToken == "" {
		t.Error("master join returned an empty livekit_token")
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil)
	if status != http.StatusOK {
		t.Fatalf("second join = %d, want 200, body: %s", status, body)
	}

	detail := e.room(one, room.ID)
	if !detail.IsLive {
		t.Error("room should be live after the master joined")
	}
	if detail.ParticipantCount != 2 {
		t.Errorf("participant_count = %d, want 2", detail.ParticipantCount)
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/leave", two, nil)
	if status != http.StatusOK {
		t.Fatalf("leave = %d, want 200, body: %s", status, body)
	}

	status, body = e.request(http.MethodPatch, "/api/rooms/"+room.ID+"/lock", one, map[string]any{"locked": true})
	if status != http.StatusOK {
		t.Fatalf("lock = %d, want 200, body: %s", status, body)
	}
	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil)
	if status != http.StatusForbidden {
		t.Fatalf("join locked room = %d, want 403, body: %s", status, body)
	}
	status, body = e.request(http.MethodPatch, "/api/rooms/"+room.ID+"/lock", one, map[string]any{"locked": false})
	if status != http.StatusOK {
		t.Fatalf("unlock = %d, want 200, body: %s", status, body)
	}
	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil)
	if status != http.StatusOK {
		t.Fatalf("join after unlock = %d, want 200, body: %s", status, body)
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/close", one, nil)
	if status != http.StatusOK {
		t.Fatalf("close = %d, want 200, body: %s", status, body)
	}

	var presenceCount int
	err := e.pg.Pool.QueryRow(context.Background(),
		`SELECT COUNT(*) FROM user_presence WHERE user_id::text = $1`, twoID,
	).Scan(&presenceCount)
	if err != nil {
		t.Fatalf("check presence row: %v", err)
	}
	if presenceCount != 0 {
		t.Error("closing the room must clear the presence pointer of everyone inside")
	}

	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil)
	if status != http.StatusForbidden {
		t.Fatalf("join after close = %d, want 403, body: %s", status, body)
	}
	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", one, nil)
	if status != http.StatusOK {
		t.Fatalf("master rejoin after close = %d, want 200, body: %s", status, body)
	}

	status, body = e.request(http.MethodGet, "/api/rooms?search=lifecycle", one, nil)
	if status != http.StatusOK {
		t.Fatalf("list rooms = %d, want 200, body: %s", status, body)
	}
	var list struct {
		Rooms []roomResponse `json:"rooms"`
		Total int            `json:"total"`
	}
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatalf("decode list: %v", err)
	}
	if list.Total != 1 || len(list.Rooms) != 1 || list.Rooms[0].ID != room.ID {
		t.Errorf("search result = %+v, want only room %s", list, room.ID)
	}

	status, body = e.request(http.MethodGet, "/api/rooms?search=no-such-room", one, nil)
	if status != http.StatusOK {
		t.Fatalf("empty search = %d, want 200, body: %s", status, body)
	}
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatalf("decode empty list: %v", err)
	}
	if list.Total != 0 {
		t.Errorf("unmatched search total = %d, want 0", list.Total)
	}

	status, body = e.request(http.MethodGet, "/api/rooms/mine", one, nil)
	if status != http.StatusOK {
		t.Fatalf("my rooms = %d, want 200, body: %s", status, body)
	}
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatalf("decode my rooms: %v", err)
	}
	found := false
	for _, r := range list.Rooms {
		if r.ID == room.ID {
			found = true
		}
	}
	if !found {
		t.Errorf("my rooms = %+v, want room %s in the list", list, room.ID)
	}
}

func TestCreateRoomValidation(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	cases := []struct {
		name string
		body any
	}{
		{"empty", map[string]any{}},
		{"missing movies", map[string]any{"title": "x", "room_mode": "open"}},
		{"bad mode", map[string]any{
			"title": "x", "room_mode": "banana",
			"movies": []map[string]any{{"tmdb_id": 1, "title": "m"}},
		}},
		{"long title", map[string]any{
			"title": string(make([]byte, 61)), "room_mode": "open",
			"movies": []map[string]any{{"tmdb_id": 1, "title": "m"}},
		}},
	}

	for _, tc := range cases {
		status, body := e.request(http.MethodPost, "/api/rooms", token, tc.body)
		if status != http.StatusBadRequest {
			t.Errorf("%s: status = %d, want 400, body: %s", tc.name, status, body)
		}
	}
}

func TestMovieSearch(t *testing.T) {
	e := newTestEnv(t)
	token := e.login()

	status, body := e.request(http.MethodGet, "/api/movies/search?q=stub", token, nil)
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
	if len(response.Movies) != 1 || response.Movies[0].Title != "Stub Movie" {
		t.Errorf("movies = %+v, want the stub result", response.Movies)
	}

	status, _ = e.request(http.MethodGet, "/api/movies/search", token, nil)
	if status != http.StatusBadRequest {
		t.Errorf("movie search without q = %d, want 400", status)
	}
}
