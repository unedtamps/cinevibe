//go:build integration

package integration

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

func dialWS(t *testing.T, baseURL, roomID, token string) *websocket.Conn {
	t.Helper()

	wsURL := "ws" + strings.TrimPrefix(baseURL, "http") + "/ws/room/" + roomID + "?token=" + token
	conn, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("dial ws: %v", err)
	}
	t.Cleanup(func() { conn.Close() })
	return conn
}

func readUntil(t *testing.T, conn *websocket.Conn, wantType string) map[string]any {
	t.Helper()

	deadline := time.Now().Add(3 * time.Second)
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

func TestWebSocketRoles(t *testing.T) {
	e := newTestEnv(t)
	one := e.loginAs("one")
	two := e.loginAs("two")
	oneID := e.userID(one)
	twoID := e.userID(two)

	room := e.createRoom(one, "ws-room")

	status, body := e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", one, nil)
	if status != http.StatusOK {
		t.Fatalf("master join = %d, body: %s", status, body)
	}
	status, body = e.request(http.MethodPost, "/api/rooms/"+room.ID+"/join", two, nil)
	if status != http.StatusOK {
		t.Fatalf("second join = %d, body: %s", status, body)
	}

	connOne := dialWS(t, e.server.URL, room.ID, one)
	connTwo := dialWS(t, e.server.URL, room.ID, two)

	state := readUntil(t, connOne, "room_state")
	if state["state"] == nil {
		t.Error("room_state message carries no state")
	}
	readUntil(t, connTwo, "room_state")

	if err := connOne.WriteJSON(map[string]any{
		"type":    "give_mic",
		"payload": map[string]any{"target_id": twoID},
	}); err != nil {
		t.Fatalf("write give_mic: %v", err)
	}
	granted := readUntil(t, connTwo, "mic_granted")
	if granted["user_id"] != twoID {
		t.Errorf("mic_granted user_id = %v, want %s", granted["user_id"], twoID)
	}

	if err := connTwo.WriteJSON(map[string]any{"type": "hand_raise"}); err != nil {
		t.Fatalf("write hand_raise: %v", err)
	}
	raised := readUntil(t, connOne, "hand_raised")
	if raised["user_id"] != twoID {
		t.Errorf("hand_raised user_id = %v, want %s", raised["user_id"], twoID)
	}

	if err := connOne.WriteJSON(map[string]any{
		"type":    "make_master",
		"payload": map[string]any{"target_id": twoID},
	}); err != nil {
		t.Fatalf("write make_master: %v", err)
	}

	promoted := readUntil(t, connOne, "role_changed")
	if promoted["user_id"] != twoID || promoted["new_role"] != "master" {
		t.Errorf("promoted role_changed = %v, want %s as master", promoted, twoID)
	}
	revoked := readUntil(t, connOne, "mic_revoked")
	if revoked["user_id"] != oneID {
		t.Errorf("mic_revoked user_id = %v, want %s", revoked["user_id"], oneID)
	}
	demoted := readUntil(t, connOne, "role_changed")
	if demoted["user_id"] != oneID || demoted["new_role"] != "listener" {
		t.Errorf("demoted role_changed = %v, want %s as listener", demoted, oneID)
	}

	// The new master now owns the room, so MyRooms follows the transfer.
	status, body = e.request(http.MethodGet, "/api/rooms/mine", two, nil)
	if status != http.StatusOK {
		t.Fatalf("my rooms for new master = %d, body: %s", status, body)
	}
	var mine struct {
		Rooms []struct {
			ID string `json:"id"`
		} `json:"rooms"`
	}
	if err := json.Unmarshal(body, &mine); err != nil {
		t.Fatalf("decode my rooms: %v", err)
	}
	found := false
	for _, r := range mine.Rooms {
		if r.ID == room.ID {
			found = true
		}
	}
	if !found {
		t.Errorf("new master my rooms = %+v, want room %s", mine.Rooms, room.ID)
	}
}
