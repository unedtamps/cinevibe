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
// than the shared 3s reader because the empty-room path waits out its grace.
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

func waitForChatCount(t *testing.T, e *testEnv, token, roomID string, want int) {
	t.Helper()

	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if len(e.chatHistory(token, roomID, "").Messages) == want {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("chat count never reached %d", want)
}

// TestMasterLeaveKeepsRoomOpen: the host walking out no longer ends the
// conversation; everybody else gets a heads-up and keeps talking.
func TestMasterLeaveKeepsRoomOpen(t *testing.T) {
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

	// Leave something in the chat so the room proving it survived is real.
	if err := connListener.WriteJSON(map[string]any{
		"type":    "chat_message",
		"payload": map[string]any{"content": "keep talking"},
	}); err != nil {
		t.Fatalf("write chat_message: %v", err)
	}
	waitForChatCount(t, e, listener, room.ID, 1)

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/leave", master, nil); status != http.StatusOK {
		t.Fatalf("host leave = %d, body: %s", status, body)
	}

	// The room announces the host's departure without closing.
	event := readUntilWithin(t, connListener, "master_left", 3*time.Second)
	if message, _ := event["message"].(string); message == "" {
		t.Errorf("master_left carries no message: %v", event)
	}

	if got := e.room(listener, room.ID); !got.IsLive {
		t.Error("room closed even though a listener was still present")
	}
	if history := e.chatHistory(listener, room.ID, ""); len(history.Messages) != 1 {
		t.Errorf("chat after host left = %d messages, want 1", len(history.Messages))
	}

	// The listener is still a participant and can keep chatting.
	if err := connListener.WriteJSON(map[string]any{
		"type":    "chat_message",
		"payload": map[string]any{"content": "still here"},
	}); err != nil {
		t.Fatalf("write second chat_message: %v", err)
	}
	waitForChatCount(t, e, listener, room.ID, 2)
}

// TestSoloMasterLeaveClosesRoom: nobody remains, so the room ends.
func TestSoloMasterLeaveClosesRoom(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")
	other := e.loginAs("two")

	room := e.createRoom(master, "solo-host-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/leave", master, nil); status != http.StatusOK {
		t.Fatalf("host leave = %d, body: %s", status, body)
	}

	if got := e.room(master, room.ID); got.IsLive {
		t.Error("empty room is still live after the host left")
	}
	if status, _ := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", other, nil); status != http.StatusForbidden {
		t.Errorf("join after empty-close = %d, want 403", status)
	}
}

// TestLastParticipantClosesRoom: the host leaves first, the last listener
// later, and that final exit ends the room and its chat history.
func TestLastParticipantClosesRoom(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")
	listener := e.loginAs("two")

	room := e.createRoom(master, "last-person-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join = %d, body: %s", status, body)
	}

	connListener := dialWS(t, e.server.URL, room.ID, listener)
	readUntil(t, connListener, "room_state")
	if err := connListener.WriteJSON(map[string]any{
		"type":    "chat_message",
		"payload": map[string]any{"content": "last words"},
	}); err != nil {
		t.Fatalf("write chat_message: %v", err)
	}
	waitForChatCount(t, e, listener, room.ID, 1)

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/leave", master, nil); status != http.StatusOK {
		t.Fatalf("host leave = %d, body: %s", status, body)
	}
	if got := e.room(listener, room.ID); !got.IsLive {
		t.Fatal("room closed while the listener was still present")
	}

	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/leave", listener, nil); status != http.StatusOK {
		t.Fatalf("listener leave = %d, body: %s", status, body)
	}

	if got := e.room(listener, room.ID); got.IsLive {
		t.Error("room is still live after the last participant left")
	}
	if history := e.chatHistory(listener, room.ID, ""); len(history.Messages) != 0 {
		t.Errorf("chat after empty-close = %d messages, want 0", len(history.Messages))
	}
}

// TestMasterDisconnectKeepsRoomOpen: a socket drop is a leave too, and it
// must not end a room that still has people in it.
func TestMasterDisconnectKeepsRoomOpen(t *testing.T) {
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

	// The listener hears about it immediately, not after the empty grace.
	event := readUntilWithin(t, connListener, "master_left", 3*time.Second)
	if message, _ := event["message"].(string); message == "" {
		t.Errorf("master_left carries no message: %v", event)
	}

	time.Sleep(4 * time.Second)
	if got := e.room(listener, room.ID); !got.IsLive {
		t.Error("room closed after the host disconnected while a listener stayed")
	}
}

// TestEmptyRoomDisconnectClosesRoom: a room with nobody left closes once the
// reconnect window passes.
func TestEmptyRoomDisconnectClosesRoom(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")

	room := e.createRoom(master, "empty-drop-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}

	connMaster := dialWS(t, e.server.URL, room.ID, master)
	readUntil(t, connMaster, "room_state")
	connMaster.Close()

	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		if !e.room(master, room.ID).IsLive {
			return
		}
		time.Sleep(200 * time.Millisecond)
	}
	t.Fatal("empty room stayed live after the last socket disconnected")
}

// TestEmptyRoomReconnectKeepsOpen: refreshing a room you are alone in must
// not close it.
func TestEmptyRoomReconnectKeepsOpen(t *testing.T) {
	e := newTestEnv(t)
	master := e.loginAs("one")

	room := e.createRoom(master, "refresh-room")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host join = %d, body: %s", status, body)
	}

	connMaster := dialWS(t, e.server.URL, room.ID, master)
	readUntil(t, connMaster, "room_state")
	connMaster.Close()

	// Rejoin well inside the grace window, like a page refresh does.
	time.Sleep(500 * time.Millisecond)
	if status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", master, nil); status != http.StatusOK {
		t.Fatalf("host rejoin = %d, body: %s", status, body)
	}
	reconnected := dialWS(t, e.server.URL, room.ID, master)
	readUntil(t, reconnected, "room_state")

	time.Sleep(4 * time.Second)
	if got := e.room(master, room.ID); !got.IsLive {
		t.Fatal("room closed even though a participant reconnected in time")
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
