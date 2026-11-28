package postgres

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
)

// ChatStore stores ephemeral room chat history in PostgreSQL. Every append
// refreshes a 24-hour sliding expiry for the room's messages, Recent reads
// the tail in chronological order, and Clear wipes the room on close.
type ChatStore struct {
	pool *pgxpool.Pool
}

const chatTTL = 24 * time.Hour

func (s *ChatStore) Append(ctx context.Context, msg *models.ChatMessage) error {
	expiresAt := time.Now().Add(chatTTL)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO room_chat_messages (id, room_id, user_id, display_name, content, sent_at, expires_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		msg.ID, msg.RoomID, msg.UserID, msg.DisplayName, msg.Content, msg.SentAt, expiresAt,
	); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx,
		`UPDATE room_chat_messages SET expires_at = $2 WHERE room_id = $1 AND expires_at > now()`,
		msg.RoomID, expiresAt,
	); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

func (s *ChatStore) Recent(ctx context.Context, roomID uuid.UUID, limit int) ([]models.ChatMessage, error) {
	if limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}

	rows, err := s.pool.Query(ctx,
		`SELECT id, room_id, user_id, display_name, content, sent_at
		 FROM (
		     SELECT seq, id, room_id, user_id, display_name, content, sent_at
		     FROM room_chat_messages
		     WHERE room_id = $1 AND expires_at > now()
		     ORDER BY seq DESC
		     LIMIT $2
		 ) recent
		 ORDER BY seq ASC`,
		roomID, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	messages := make([]models.ChatMessage, 0)
	for rows.Next() {
		var msg models.ChatMessage
		if err := rows.Scan(&msg.ID, &msg.RoomID, &msg.UserID, &msg.DisplayName, &msg.Content, &msg.SentAt); err != nil {
			return nil, err
		}
		messages = append(messages, msg)
	}
	return messages, rows.Err()
}

// Clear deletes a room's chat history. Closing the room calls this so history
// lives only as long as the conversation does.
func (s *ChatStore) Clear(ctx context.Context, roomID uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM room_chat_messages WHERE room_id = $1`, roomID)
	return err
}
