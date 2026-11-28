//go:build integration

package integration

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"
)

type chatEnvelope struct {
	Messages []struct {
		ID          string `json:"id"`
		RoomID      string `json:"room_id"`
		UserID      string `json:"user_id"`
		DisplayName string `json:"display_name"`
		Content     string `json:"content"`
		SentAt      string `json:"sent_at"`
	} `json:"messages"`
}

func (e *testEnv) chatHistory(token, roomID, limit string) chatEnvelope {
	e.t.Helper()

	status, body := e.request(http.MethodGet, "/api/rooms/"+roomID+"/chat"+limit, token, nil)
	if status != http.StatusOK {
		e.t.Fatalf("chat history = %d, want 200, body: %s", status, body)
	}
	var envelope chatEnvelope
	if err := json.Unmarshal(body, &envelope); err != nil {
		e.t.Fatalf("decode chat history: %v", err)
	}
	return envelope
}

func TestChat(t *testing.T) {
	e := newTestEnv(t)
	one := e.loginAs("one")
	two := e.loginAs("two")
	twoID := e.userID(two)

	room := e.createRoom(one, "chat-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", one, nil); status != http.StatusOK {
		t.Fatalf("master join = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil); status != http.StatusOK {
		t.Fatalf("second join = %d, body: %s", status, body)
	}

	// A fresh room has no chat history.
	if history := e.chatHistory(one, room.ID, ""); len(history.Messages) != 0 {
		t.Fatalf("fresh room chat = %d messages, want 0", len(history.Messages))
	}

	connOne := dialWS(t, e.server.URL, room.ID, one)
	connTwo := dialWS(t, e.server.URL, room.ID, two)
	readUntil(t, connOne, "room_state")
	readUntil(t, connTwo, "room_state")

	if err := connTwo.WriteJSON(map[string]any{
		"type":    "chat_message",
		"payload": map[string]any{"content": "hello from two"},
	}); err != nil {
		t.Fatalf("write chat_message: %v", err)
	}

	// The broadcast reaches both participants, including the sender.
	sentBy := func(msg map[string]any) {
		if inner, ok := msg["message"].(map[string]any); ok {
			if inner["content"] != "hello from two" {
				t.Errorf("chat content = %v, want hello from two", inner["content"])
			}
			if inner["user_id"] != twoID {
				t.Errorf("chat user_id = %v, want %s", inner["user_id"], twoID)
			}
			if inner["display_name"] != "Stub Two" {
				t.Errorf("chat display_name = %v, want Stub Two", inner["display_name"])
			}
			if _, ok := inner["sent_at"].(string); !ok {
				t.Errorf("chat sent_at = %v, want a timestamp", inner["sent_at"])
			}
			if _, ok := inner["id"].(string); !ok {
				t.Errorf("chat id = %v, want a uuid", inner["id"])
			}
		} else {
			t.Errorf("chat event carries no message: %v", msg)
		}
	}
	sentBy(readUntil(t, connOne, "chat"))
	sentBy(readUntil(t, connTwo, "chat"))

	// The async writer persists to PostgreSQL; poll until the history shows it.
	deadline := time.Now().Add(3 * time.Second)
	persisted := false
	for time.Now().Before(deadline) {
		history := e.chatHistory(one, room.ID, "")
		if len(history.Messages) == 1 {
			m := history.Messages[0]
			if m.Content != "hello from two" || m.UserID != twoID || m.DisplayName != "Stub Two" || m.SentAt == "" || m.ID == "" {
				t.Fatalf("persisted chat message = %+v, want the full message", m)
			}
			persisted = true
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if !persisted {
		t.Fatal("chat message never reached postgres")
	}

	// A late joiner queries the history and sees the past messages.
	if history := e.chatHistory(two, room.ID, "?limit=1"); len(history.Messages) != 1 {
		t.Fatalf("late joiner chat = %d messages, want 1", len(history.Messages))
	}

	// Oversized content is dropped: no broadcast, no persistence.
	if err := connTwo.WriteJSON(map[string]any{
		"type":    "chat_message",
		"payload": map[string]any{"content": strings.Repeat("x", 501)},
	}); err != nil {
		t.Fatalf("write oversized chat_message: %v", err)
	}
	time.Sleep(300 * time.Millisecond)
	if history := e.chatHistory(one, room.ID, ""); len(history.Messages) != 1 {
		t.Fatalf("oversized chat was persisted: %d messages, want 1", len(history.Messages))
	}

	// Closing the room deletes the chat history with it.
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/close", one, nil); status != http.StatusOK {
		t.Fatalf("close = %d, body: %s", status, body)
	}
	if history := e.chatHistory(two, room.ID, ""); len(history.Messages) != 0 {
		t.Fatalf("chat after close = %d messages, want 0", len(history.Messages))
	}
}
