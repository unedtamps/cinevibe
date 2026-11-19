//go:build integration

package integration

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// readUntilWithin waits for a websocket message of wantType, allowing longer
// than the shared 3s reader because the disconnect path waits out the grace.
func readUntilWithin(t *testing.T, conn *websocket.Conn, wantType string, timeout time.Duration) map[string]any {
	t.Helper()

	deadline := time.Now().Add(timeout)
	for {
		if err := conn.SetReadDeadline(deadline); err != nil {
			t.Fatalf("set read deadline: %v", err)
		}
		_, data, err := conn.ReadMessage()
		if err != nil {
			t.Fatalf("waiting for %q: %v", wantType, err)
		}
		var msg map[string]any
		if err := json.Unmarshal(data, &msg); err != nil {
			continue
		}
		if msg["type"] == wantType {
			return msg
		}
	}
}

// readFor drains messages until the window closes, then returns what arrived.
func readFor(t *testing.T, conn *websocket.Conn, window time.Duration) []map[string]any {
	t.Helper()

	var messages []map[string]any
	deadline := time.Now().Add(window)
	_ = conn.SetReadDeadline(deadline)
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			return messages
		}
		var msg map[string]any
		if err := json.Unmarshal(data, &msg); err == nil {
			messages = append(messages, msg)
		}
	}
}

// TestMasterLeaveClosesRoom pins the explicit path: the host's Leave ends the
// room, clears its chat history, and tells everyone else why.
func TestMasterLeaveClosesRoom(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")
	listener := e.loginAs("two")

	room := e.createRoom(master, "host-leave-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join = %d, body: %s", status, body)
	}

	connMaster := dialWS(t, e.server.URL, room.ID, master)
	connListener := dialWS(t, e.server.URL, room.ID, listener)
	readUntil(t, connMaster, "room_state")
	readUntil(t, connListener, "room_state")

	// Leave a chat message behind so the close can prove it was cleared.
	if err := connListener.WriteJSON(map[string]any{
		"type":    "chat_message",
		"payload": map[string]any{"content": "see you"},
	}); err != nil {
		t.Fatalf("write chat_message: %v", err)
	}
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if len(e.chatHistory(listener, room.ID, "").Messages) == 1 {
			break
		}
		time.Sleep(50 * time.Millisecond)
	}
	if history := e.chatHistory(listener, room.ID, ""); len(history.Messages) != 1 {
		t.Fatalf("chat before close = %d messages, want 1", len(history.Messages))
	}

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/leave", master, nil); status != http.StatusOK {
		t.Fatalf("host leave = %d, body: %s", status, body)
	}

	event := readUntilWithin(t, connListener, "room_closed", 3*time.Second)
	if event["reason"] != "master_left" {
		t.Errorf("room_closed reason = %v, want master_left", event["reason"])
	}
	if message, _ := event["message"].(string); message == "" {
		t.Errorf("room_closed carries no message: %v", event)
	}

	if got := e.room(listener, room.ID); got.IsLive {
		t.Error("room is still live after the host left")
	}
	if history := e.chatHistory(listener, room.ID, ""); len(history.Messages) != 0 {
		t.Errorf("chat after close = %d messages, want 0", len(history.Messages))
	}

	// A late listener can no longer join the closed room.
	if status, _ := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", listener, nil); status != http.StatusForbidden {
		t.Errorf("join after close = %d, want 403", status)
	}
}

// TestCloseRoomNotifiesParticipants pins the manual path: the host closing the
// room tells everyone else with the closed reason.
func TestCloseRoomNotifiesParticipants(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")
	listener := e.loginAs("two")

	room := e.createRoom(master, "host-close-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join = %d, body: %s", status, body)
	}

	connMaster := dialWS(t, e.server.URL, room.ID, master)
	connListener := dialWS(t, e.server.URL, room.ID, listener)
	readUntil(t, connMaster, "room_state")
	readUntil(t, connListener, "room_state")

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/close", master, nil); status != http.StatusOK {
		t.Fatalf("close = %d, body: %s", status, body)
	}

	event := readUntilWithin(t, connListener, "room_closed", 3*time.Second)
	if event["reason"] != "closed" {
		t.Errorf("room_closed reason = %v, want closed", event["reason"])
	}
	if message, _ := event["message"].(string); message == "" {
		t.Errorf("room_closed carries no message: %v", event)
	}
	if got := e.room(listener, room.ID); got.IsLive {
		t.Error("room is still live after being closed")
	}
}

// TestMasterDisconnectClosesRoom covers the other exit: closing the tab ends
// the room once the reconnect grace runs out.
func TestMasterDisconnectClosesRoom(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")
	listener := e.loginAs("two")

	room := e.createRoom(master, "host-drop-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join = %d, body: %s", status, body)
	}

	connMaster := dialWS(t, e.server.URL, room.ID, master)
	connListener := dialWS(t, e.server.URL, room.ID, listener)
	readUntil(t, connMaster, "room_state")
	readUntil(t, connListener, "room_state")

	connMaster.Close()

	event := readUntilWithin(t, connListener, "room_closed", 8*time.Second)
	if event["reason"] != "master_left" {
		t.Errorf("room_closed reason = %v, want master_left", event["reason"])
	}
	if got := e.room(listener, room.ID); got.IsLive {
		t.Error("room is still live after the host disconnected")
	}
}

// TestMasterReconnectKeepsRoomOpen pins the grace period: a refresh or a
// flaky connection must not end the room for everyone.
func TestMasterReconnectKeepsRoomOpen(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")
	listener := e.loginAs("two")

	room := e.createRoom(master, "host-refresh-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join = %d, body: %s", status, body)
	}

	connMaster := dialWS(t, e.server.URL, room.ID, master)
	connListener := dialWS(t, e.server.URL, room.ID, listener)
	readUntil(t, connMaster, "room_state")
	readUntil(t, connListener, "room_state")

	// The host's socket drops and comes back well inside the grace window.
	connMaster.Close()
	time.Sleep(500 * time.Millisecond)

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host rejoin = %d, body: %s", status, body)
	}
	reconnected := dialWS(t, e.server.URL, room.ID, master)
	readUntil(t, reconnected, "room_state")

	// Past the grace window the room must still be live.
	time.Sleep(4 * time.Second)
	if got := e.room(listener, room.ID); !got.IsLive {
		t.Fatal("room closed even though the host reconnected in time")
	}

	for _, msg := range readFor(t, connListener, 300*time.Millisecond) {
		if msg["type"] == "room_closed" {
			t.Fatalf("listener received room_closed after a reconnect: %v", msg)
		}
	}
}
