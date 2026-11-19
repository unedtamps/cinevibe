//go:build integration

package integration

import (
	"net"
	"net/http"
	"testing"
	"time"
)

// TestJoinOtherRoomLeavesPrevious pins the switch contract: joining a second
// room removes the user from the first, tells its participants, and leaves the
// old room running while anyone remains.
func TestJoinOtherRoomLeavesPrevious(t *testing.T) {
	e := newTestEnv(t)
	host := e.loginAs("one")
	listener := e.loginAs("two")
	hostID := e.userID(host)

	roomA := e.createRoom(host, "switch-from-a")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", host, nil); status != http.StatusOK {
		t.Fatalf("host join A = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join A = %d, body: %s", status, body)
	}

	connListener := dialWS(t, e.server.URL, roomA.ID, listener)
	readUntil(t, connListener, "room_state")

	roomB := e.createRoom(host, "switch-to-b")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomB.ID+"/join", host, nil); status != http.StatusOK {
		t.Fatalf("host join B = %d, body: %s", status, body)
	}

	// A hears that the host left, and that the room still has no master.
	left := readUntilWithin(t, connListener, "participant_left", 3*time.Second)
	if left["user_id"] != hostID {
		t.Errorf("participant_left user_id = %v, want %s", left["user_id"], hostID)
	}
	notice := readUntilWithin(t, connListener, "master_left", 3*time.Second)
	if message, _ := notice["message"].(string); message == "" {
		t.Errorf("master_left carries no message: %v", notice)
	}

	if got := e.room(listener, roomA.ID); !got.IsLive || got.ParticipantCount != 1 {
		t.Errorf("room A = live %v with %d participants, want live with 1", got.IsLive, got.ParticipantCount)
	}
	if got := e.room(host, roomB.ID); got.ParticipantCount != 1 {
		t.Errorf("room B participant count = %d, want 1", got.ParticipantCount)
	}
}

// TestJoinOtherRoomClosesEmptyPrevious: switching out of a room you alone were
// in closes it, chat included.
func TestJoinOtherRoomClosesEmptyPrevious(t *testing.T) {
	e := newTestEnv(t)
	host := e.loginAs("one")
	other := e.loginAs("two")

	roomA := e.createRoom(host, "empty-switch-a")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", host, nil); status != http.StatusOK {
		t.Fatalf("host join A = %d, body: %s", status, body)
	}

	roomB := e.createRoom(host, "empty-switch-b")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomB.ID+"/join", host, nil); status != http.StatusOK {
		t.Fatalf("host join B = %d, body: %s", status, body)
	}

	if got := e.room(host, roomA.ID); got.IsLive {
		t.Error("empty room A stayed live after the host switched away")
	}
	if status, _ := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", other, nil); status != http.StatusForbidden {
		t.Errorf("join closed room A = %d, want 403", status)
	}
}

// TestJoinOtherRoomDisconnectsOldSocket: a tab left open in the old room is
// disconnected, so it cannot keep talking into a room the user already left.
func TestJoinOtherRoomDisconnectsOldSocket(t *testing.T) {
	e := newTestEnv(t)
	host := e.loginAs("one")
	listener := e.loginAs("two")
	hostID := e.userID(host)

	roomA := e.createRoom(host, "socket-switch-a")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", host, nil); status != http.StatusOK {
		t.Fatalf("host join A = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", listener, nil); status != http.StatusOK {
		t.Fatalf("listener join A = %d, body: %s", status, body)
	}

	connHost := dialWS(t, e.server.URL, roomA.ID, host)
	connListener := dialWS(t, e.server.URL, roomA.ID, listener)
	readUntil(t, connHost, "room_state")
	readUntil(t, connListener, "room_state")

	roomB := e.createRoom(host, "socket-switch-b")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomB.ID+"/join", host, nil); status != http.StatusOK {
		t.Fatalf("host join B = %d, body: %s", status, body)
	}

	left := readUntilWithin(t, connListener, "participant_left", 3*time.Second)
	if left["user_id"] != hostID {
		t.Errorf("participant_left user_id = %v, want %s", left["user_id"], hostID)
	}

	deadline := time.Now().Add(2 * time.Second)
	for {
		connHost.SetReadDeadline(deadline)
		if _, _, err := connHost.ReadMessage(); err != nil {
			if ne, ok := err.(net.Error); ok && ne.Timeout() {
				t.Fatal("old room socket was not disconnected")
			}
			break // closed, as expected
		}
		if time.Now().After(deadline) {
			t.Fatal("old room socket kept receiving messages")
		}
	}

	if got := e.room(listener, roomA.ID); !got.IsLive {
		t.Error("room A closed even though the listener stayed")
	}
}

// TestJoinLockedRoomKeepsCurrentRoom: a rejected join must never evict the
// user from the room they are already in.
func TestJoinLockedRoomKeepsCurrentRoom(t *testing.T) {
	e := newTestEnv(t)
	one := e.loginAs("one")
	two := e.loginAs("two")

	roomA := e.createRoom(one, "locked-target-a")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomA.ID+"/join", one, nil); status != http.StatusOK {
		t.Fatalf("join A = %d, body: %s", status, body)
	}

	roomB := e.createRoom(two, "locked-target-b")
	if status, body := e.request(http.MethodPost, "/api/rooms/"+roomB.ID+"/join", two, nil); status != http.StatusOK {
		t.Fatalf("join B = %d, body: %s", status, body)
	}
	if status, body := e.request(http.MethodPatch, "/api/rooms/"+roomB.ID+"/lock", two, map[string]any{"locked": true}); status != http.StatusOK {
		t.Fatalf("lock B = %d, body: %s", status, body)
	}

	if status, _ := e.request(http.MethodPost, "/api/rooms/"+roomB.ID+"/join", one, nil); status != http.StatusForbidden {
		t.Fatalf("join locked B = %d, want 403", status)
	}

	if got := e.room(one, roomA.ID); !got.IsLive || got.ParticipantCount != 1 {
		t.Errorf("room A = live %v with %d participants, want live with 1", got.IsLive, got.ParticipantCount)
	}
}
