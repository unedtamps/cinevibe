package websocket

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
)

// ChatWriter persists chat messages to PostgreSQL off the hot path. The hub
// broadcasts a message to the room immediately, then hands it to the writer;
// a full queue drops the write, because chat is ephemeral and the next
// message follows in seconds.
type ChatWriter struct {
	ch    chan *models.ChatMessage
	store *postgres.ChatStore
}

func NewChatWriter(store *postgres.ChatStore) *ChatWriter {
	return &ChatWriter{
		ch:    make(chan *models.ChatMessage, 256),
		store: store,
	}
}

func (w *ChatWriter) Save(msg *models.ChatMessage) {
	select {
	case w.ch <- msg:
	default:
	}
}

func (w *ChatWriter) Run() {
	for msg := range w.ch {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		_ = w.store.Append(ctx, msg)
		cancel()
	}
}

func (h *Hub) handleChatMessage(c *Client, msg models.WSMessage) {
	payload, ok := msg.Payload.(map[string]interface{})
	if !ok {
		return
	}
	content, _ := payload["content"].(string)

	roomUID, userUID := parseUUIDs(c)

	message := models.ChatMessage{
		ID:          uuid.New(),
		RoomID:      roomUID,
		UserID:      userUID,
		DisplayName: "",
		Content:     content,
		SentAt:      time.Now(),
	}
	if err := message.Validate(); err != nil {
		return
	}

	if user, err := h.pg.Users.FindByID(context.Background(), userUID); err == nil {
		message.DisplayName = user.DisplayName
	}

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":    "chat",
			"message": message,
		},
	}

	h.chat.Save(&message)
}
