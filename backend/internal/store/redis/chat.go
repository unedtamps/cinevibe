package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/redis/go-redis/v9"
)

// Chat history lives in a Redis list per room: RPUSH appends in send order,
// LRANGE reads the tail for late joiners. Every append refreshes a 24-hour
// sliding expiry, matching the presence keys: an active room keeps its chat,
// an abandoned one goes quiet after a day.
type ChatStore struct {
	client *redis.Client
}

const chatTTL = 24 * time.Hour

func (s *ChatStore) Append(ctx context.Context, msg *models.ChatMessage) error {
	data, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("marshal chat message: %w", err)
	}

	key := roomChatKey(msg.RoomID)
	pipe := s.client.Pipeline()
	pipe.RPush(ctx, key, data)
	pipe.Expire(ctx, key, chatTTL)
	_, err = pipe.Exec(ctx)
	return err
}

func (s *ChatStore) Recent(ctx context.Context, roomID uuid.UUID, limit int) ([]models.ChatMessage, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}

	values, err := s.client.LRange(ctx, roomChatKey(roomID), int64(-limit), -1).Result()
	if err != nil {
		return nil, err
	}

	messages := make([]models.ChatMessage, 0, len(values))
	for _, value := range values {
		var msg models.ChatMessage
		if err := json.Unmarshal([]byte(value), &msg); err != nil {
			continue
		}
		messages = append(messages, msg)
	}
	return messages, nil
}

// Clear deletes a room's chat history. Closing the room calls this, so the
// history lives exactly as long as the conversation does.
func (s *ChatStore) Clear(ctx context.Context, roomID uuid.UUID) error {
	return s.client.Del(ctx, roomChatKey(roomID)).Err()
}

func roomChatKey(id uuid.UUID) string {
	return "room:" + id.String() + ":chat"
}
