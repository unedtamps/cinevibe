// Package rooms holds the lifecycle logic shared by the HTTP handlers and the
// websocket hub when a room ends.
package rooms

import (
	"context"

	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
)

// Reasons carried by the room_closed websocket event.
const (
	ReasonClosed = "closed"
)

// ClosedEvent is the websocket payload that tells clients why the room ended.
func ClosedEvent(reason, message string) map[string]any {
	return map[string]any{
		"type":    "room_closed",
		"reason":  reason,
		"message": message,
	}
}

// MasterLeftEvent tells the room its host walked out while it stays open.
func MasterLeftEvent() map[string]any {
	return map[string]any{
		"type":    "master_left",
		"message": "The room is still open.",
	}
}

// Closer ends a room exactly once: it flips the room out of live, clears
// presence for everyone, and deletes the chat history. Both the leave/close
// endpoints and the websocket disconnect path go through it, so a room's end
// always looks the same no matter how it was triggered.
type Closer struct {
	pg   *postgres.Store
	chat *redis.ChatStore
}

func NewCloser(pg *postgres.Store, chat *redis.ChatStore) *Closer {
	return &Closer{pg: pg, chat: chat}
}

// Close reports false when the room was already closed, so callers announce
// the closure only once even when several leave paths race.
func (c *Closer) Close(ctx context.Context, roomID uuid.UUID) (bool, error) {
	closed, err := c.pg.Rooms.SetClosed(ctx, roomID)
	if err != nil || !closed {
		return closed, err
	}

	participants, _ := c.pg.Presence.GetParticipants(ctx, roomID)
	for _, p := range participants {
		c.pg.Presence.ClearUserPresence(ctx, p.UserID)
	}

	c.pg.Presence.DeleteRoom(ctx, roomID)
	_ = c.chat.Clear(ctx, roomID)

	return true, nil
}
