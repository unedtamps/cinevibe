package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PresenceStore struct {
	pool *pgxpool.Pool
}

const presenceTTL = 24 * time.Hour

type RoomParticipant struct {
	UserID   uuid.UUID `json:"user_id"`
	Role     string    `json:"role"`
	JoinedAt time.Time `json:"joined_at"`
}

// AddParticipant upserts the joiner and refreshes the expiry of every
// participant row in the room, mirroring the old whole-key TTL refresh.
func (s *PresenceStore) AddParticipant(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	expires := time.Now().Add(presenceTTL)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO room_participants (room_id, user_id, role, joined_at, expires_at)
		 VALUES ($1, $2, $3, now(), $4)
		 ON CONFLICT (room_id, user_id)
		 DO UPDATE SET role = EXCLUDED.role, joined_at = EXCLUDED.joined_at, expires_at = EXCLUDED.expires_at`,
		roomID, userID, role, expires,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`UPDATE room_participants SET expires_at = $2 WHERE room_id = $1`,
		roomID, expires,
	); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PresenceStore) RemoveParticipant(ctx context.Context, roomID, userID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `DELETE FROM room_participants WHERE room_id = $1 AND user_id = $2`, roomID, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM room_speakers WHERE room_id = $1 AND user_id = $2`, roomID, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM room_hand_raises WHERE room_id = $1 AND user_id = $2`, roomID, userID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// EvictFromOtherRooms removes the user from every room except keepRoomID and
// reports which rooms they were removed from. Joining a room calls this first,
// so a user is only ever present in one room no matter how many tabs or stale
// sockets they left behind.
func (s *PresenceStore) EvictFromOtherRooms(ctx context.Context, userID, keepRoomID uuid.UUID) ([]uuid.UUID, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	rows, err := tx.Query(ctx,
		`DELETE FROM room_participants
		 WHERE user_id = $1 AND room_id <> $2
		 RETURNING room_id`,
		userID, keepRoomID,
	)
	if err != nil {
		return nil, err
	}

	var roomIDs []uuid.UUID
	for rows.Next() {
		var roomID uuid.UUID
		if err := rows.Scan(&roomID); err != nil {
			rows.Close()
			return nil, err
		}
		roomIDs = append(roomIDs, roomID)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return nil, err
	}
	rows.Close()

	if _, err := tx.Exec(ctx,
		`DELETE FROM room_speakers WHERE user_id = $1 AND room_id <> $2`,
		userID, keepRoomID,
	); err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx,
		`DELETE FROM room_hand_raises WHERE user_id = $1 AND room_id <> $2`,
		userID, keepRoomID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return roomIDs, nil
}

func (s *PresenceStore) GetParticipants(ctx context.Context, roomID uuid.UUID) ([]RoomParticipant, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT user_id, role, joined_at FROM room_participants
		 WHERE room_id = $1 AND expires_at > now() ORDER BY joined_at`,
		roomID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	participants := make([]RoomParticipant, 0)
	for rows.Next() {
		var p RoomParticipant
		if err := rows.Scan(&p.UserID, &p.Role, &p.JoinedAt); err != nil {
			return nil, err
		}
		participants = append(participants, p)
	}
	return participants, rows.Err()
}

func (s *PresenceStore) GetParticipant(ctx context.Context, roomID, userID uuid.UUID) (*RoomParticipant, error) {
	var p RoomParticipant
	err := s.pool.QueryRow(ctx,
		`SELECT user_id, role, joined_at FROM room_participants
		 WHERE room_id = $1 AND user_id = $2 AND expires_at > now()`,
		roomID, userID,
	).Scan(&p.UserID, &p.Role, &p.JoinedAt)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (s *PresenceStore) SetParticipantRole(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	tag, err := s.pool.Exec(ctx,
		`UPDATE room_participants SET role = $3 WHERE room_id = $1 AND user_id = $2`,
		roomID, userID, role,
	)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("participant not found")
	}
	return nil
}

func (s *PresenceStore) GetParticipantCount(ctx context.Context, roomID uuid.UUID) (int64, error) {
	var count int64
	err := s.pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM room_participants WHERE room_id = $1 AND expires_at > now()`,
		roomID,
	).Scan(&count)
	return count, err
}

func (s *PresenceStore) AddSpeaker(ctx context.Context, roomID, userID uuid.UUID) error {
	expires := time.Now().Add(presenceTTL)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO room_speakers (room_id, user_id, expires_at)
		 VALUES ($1, $2, $3)
		 ON CONFLICT (room_id, user_id) DO UPDATE SET granted_at = now(), expires_at = EXCLUDED.expires_at`,
		roomID, userID, expires,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`UPDATE room_speakers SET expires_at = $2 WHERE room_id = $1`,
		roomID, expires,
	); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PresenceStore) RemoveSpeaker(ctx context.Context, roomID, userID uuid.UUID) error {
	_, err := s.pool.Exec(ctx,
		`DELETE FROM room_speakers WHERE room_id = $1 AND user_id = $2`, roomID, userID)
	return err
}

func (s *PresenceStore) GetSpeakers(ctx context.Context, roomID uuid.UUID) ([]string, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT user_id::text FROM room_speakers
		 WHERE room_id = $1 AND expires_at > now() ORDER BY granted_at`,
		roomID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	speakers := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		speakers = append(speakers, id)
	}
	return speakers, rows.Err()
}

func (s *PresenceStore) AddHandRaise(ctx context.Context, roomID, userID uuid.UUID) error {
	expires := time.Now().Add(presenceTTL)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx,
		`INSERT INTO room_hand_raises (room_id, user_id, raised_at, expires_at)
		 VALUES ($1, $2, now(), $3)
		 ON CONFLICT (room_id, user_id) DO UPDATE SET raised_at = now(), expires_at = EXCLUDED.expires_at`,
		roomID, userID, expires,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx,
		`UPDATE room_hand_raises SET expires_at = $2 WHERE room_id = $1`,
		roomID, expires,
	); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *PresenceStore) RemoveHandRaise(ctx context.Context, roomID, userID uuid.UUID) error {
	_, err := s.pool.Exec(ctx,
		`DELETE FROM room_hand_raises WHERE room_id = $1 AND user_id = $2`, roomID, userID)
	return err
}

func (s *PresenceStore) GetHandRaises(ctx context.Context, roomID uuid.UUID) ([]string, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT user_id::text FROM room_hand_raises
		 WHERE room_id = $1 AND expires_at > now() ORDER BY raised_at`,
		roomID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	handRaises := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		handRaises = append(handRaises, id)
	}
	return handRaises, rows.Err()
}

func (s *PresenceStore) SetUserRoom(ctx context.Context, userID, roomID uuid.UUID) error {
	expires := time.Now().Add(presenceTTL)
	_, err := s.pool.Exec(ctx,
		`INSERT INTO user_presence (user_id, room_id, expires_at)
		 VALUES ($1, $2, $3)
		 ON CONFLICT (user_id) DO UPDATE SET room_id = EXCLUDED.room_id, expires_at = EXCLUDED.expires_at`,
		userID, roomID, expires,
	)
	return err
}

func (s *PresenceStore) ClearUserPresence(ctx context.Context, userID uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM user_presence WHERE user_id = $1`, userID)
	return err
}

func (s *PresenceStore) DeleteRoom(ctx context.Context, roomID uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `DELETE FROM room_participants WHERE room_id = $1`, roomID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM room_speakers WHERE room_id = $1`, roomID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM room_hand_raises WHERE room_id = $1`, roomID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
