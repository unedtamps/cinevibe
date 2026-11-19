package postgres

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
)

type RoomStore struct {
	pool     *pgxpool.Pool
	users    *UserStore
	presence *PresenceStore
}

func NewRoomStore(pool *pgxpool.Pool, presence *PresenceStore, users *UserStore) *RoomStore {
	return &RoomStore{pool: pool, presence: presence, users: users}
}

const roomColumns = `id, creator_id, creator_name, title, tags, room_mode, is_locked, is_live, image_url, genres, movies, started_at, ended_at, created_at`

const participantCountExpr = `(SELECT COUNT(*) FROM room_participants p WHERE p.room_id = r.id AND p.expires_at > now())`

func (s *RoomStore) Create(ctx context.Context, room *models.Room) error {
	room.ID = uuid.New()
	room.CreatedAt = time.Now()
	room.IsLive = false

	if room.Tags == nil {
		room.Tags = []string{}
	}
	if room.Genres == nil {
		room.Genres = []string{}
	}
	if room.RoomMode == "" {
		room.RoomMode = "open"
	}
	if room.Movies == nil {
		room.Movies = []models.Movie{}
	}

	if creator, err := s.users.FindByID(ctx, room.CreatorID); err == nil {
		room.CreatorName = creator.DisplayName
	}

	for i := range room.Movies {
		m := &room.Movies[i]
		m.ID = uuid.New()
		m.RoomID = room.ID
		m.CreatedAt = time.Now()
		if m.GenreIDs == nil {
			m.GenreIDs = []int{}
		}
	}

	moviesJSON, err := json.Marshal(room.Movies)
	if err != nil {
		return fmt.Errorf("marshal movies: %w", err)
	}

	_, err = s.pool.Exec(ctx,
		`INSERT INTO rooms (`+roomColumns+`)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
		room.ID, room.CreatorID, room.CreatorName, room.Title, room.Tags,
		room.RoomMode, room.IsLocked, room.IsLive, room.ImageURL, room.Genres,
		moviesJSON, room.StartedAt, room.EndedAt, room.CreatedAt,
	)
	return err
}

func (s *RoomStore) FindByID(ctx context.Context, id uuid.UUID) (*models.Room, error) {
	return scanRoom(s.pool.QueryRow(ctx,
		`SELECT `+roomColumns+`, `+participantCountExpr+`
		 FROM rooms r WHERE r.id = $1`,
		id,
	))
}

// ListLive filters live rooms by title substring, newest first. The filter
// runs as one indexed query instead of deserializing every room in Go.
func (s *RoomStore) ListLive(ctx context.Context, search string, limit, offset int) ([]models.Room, int, error) {
	pattern := "%" + strings.ToLower(search) + "%"
	if limit <= 0 {
		var total int
		if err := s.pool.QueryRow(ctx,
			`SELECT COUNT(*) FROM rooms r WHERE r.is_live AND ($1 = '' OR lower(r.title) LIKE $2)`,
			search, pattern,
		).Scan(&total); err != nil {
			return nil, 0, err
		}
		return []models.Room{}, total, nil
	}
	if offset < 0 {
		offset = 0
	}

	rows, err := s.pool.Query(ctx,
		`SELECT `+roomColumns+`, `+participantCountExpr+`,
		 COUNT(*) OVER () AS total
		 FROM rooms r
		 WHERE r.is_live AND ($1 = '' OR lower(r.title) LIKE $2)
		 ORDER BY r.created_at DESC
		 LIMIT $3 OFFSET $4`,
		search, pattern, limit, offset,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	rooms := make([]models.Room, 0)
	total := 0
	for rows.Next() {
		var room models.Room
		if err := scanRoomRow(rows, &room, &total); err != nil {
			return nil, 0, err
		}
		rooms = append(rooms, room)
	}
	return rooms, total, rows.Err()
}

func (s *RoomStore) ListByUser(ctx context.Context, userID uuid.UUID) ([]models.Room, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT `+roomColumns+`, `+participantCountExpr+`
		 FROM rooms r WHERE r.creator_id = $1
		 ORDER BY r.created_at DESC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	rooms := make([]models.Room, 0)
	for rows.Next() {
		room, err := scanRoom(rows)
		if err != nil {
			return nil, err
		}
		rooms = append(rooms, *room)
	}
	return rooms, rows.Err()
}

func (s *RoomStore) SetLive(ctx context.Context, id uuid.UUID, live bool) error {
	if live {
		// Going live restarts the room: a previous ended_at must not linger.
		_, err := s.pool.Exec(ctx,
			`UPDATE rooms SET is_live = true, started_at = now(), ended_at = NULL WHERE id = $1`,
			id,
		)
		return err
	}
	_, err := s.pool.Exec(ctx,
		`UPDATE rooms SET is_live = false, started_at = NULL, ended_at = now() WHERE id = $1`,
		id,
	)
	return err
}

// SetClosed ends a live room and reports whether it changed. The conditional
// update makes closing idempotent when the HTTP leave path and a websocket
// disconnect race each other.
func (s *RoomStore) SetClosed(ctx context.Context, id uuid.UUID) (bool, error) {
	tag, err := s.pool.Exec(ctx,
		`UPDATE rooms SET is_live = false, started_at = NULL, ended_at = now()
		 WHERE id = $1 AND is_live = true`,
		id,
	)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (s *RoomStore) SetLocked(ctx context.Context, id uuid.UUID, locked bool) error {
	_, err := s.pool.Exec(ctx, `UPDATE rooms SET is_locked = $2 WHERE id = $1`, id, locked)
	return err
}

func (s *RoomStore) SetMode(ctx context.Context, id uuid.UUID, mode string) error {
	_, err := s.pool.Exec(ctx, `UPDATE rooms SET room_mode = $2 WHERE id = $1`, id, mode)
	return err
}

// SetCreator moves ownership to the new master. creator_id is the ownership
// index, so /rooms/mine follows the transfer without a second write.
func (s *RoomStore) SetCreator(ctx context.Context, roomID, creatorID uuid.UUID) error {
	creatorName := ""
	if creator, err := s.users.FindByID(ctx, creatorID); err == nil {
		creatorName = creator.DisplayName
	}
	_, err := s.pool.Exec(ctx,
		`UPDATE rooms SET creator_id = $2, creator_name = $3 WHERE id = $1`,
		roomID, creatorID, creatorName,
	)
	return err
}

func (s *RoomStore) GetParticipants(ctx context.Context, roomID uuid.UUID) ([]models.Participant, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT p.user_id, p.role, p.joined_at, u.display_name, u.avatar_url
		 FROM room_participants p
		 JOIN users u ON u.id = p.user_id
		 WHERE p.room_id = $1 AND p.expires_at > now()
		 ORDER BY p.joined_at`,
		roomID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var participants []models.Participant
	for rows.Next() {
		p := models.Participant{}
		if err := rows.Scan(&p.UserID, &p.Role, &p.JoinedAt, &p.DisplayName, &p.AvatarURL); err != nil {
			return nil, err
		}
		p.IsMuted = p.Role == "listener"
		participants = append(participants, p)
	}
	return participants, rows.Err()
}

func (s *RoomStore) GetParticipantRole(ctx context.Context, roomID, userID uuid.UUID) (string, error) {
	var role string
	err := s.pool.QueryRow(ctx,
		`SELECT role FROM room_participants WHERE room_id = $1 AND user_id = $2 AND expires_at > now()`,
		roomID, userID,
	).Scan(&role)
	return role, err
}

func (s *RoomStore) SetParticipantRole(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	return s.presence.SetParticipantRole(ctx, roomID, userID, role)
}

type scanRow interface {
	Scan(dest ...any) error
}

func scanRoom(row scanRow) (*models.Room, error) {
	var room models.Room
	if err := scanRoomRow(row, &room, nil); err != nil {
		return nil, err
	}
	return &room, nil
}

func scanRoomRow(row scanRow, room *models.Room, total *int) error {
	var moviesJSON []byte
	dest := []any{
		&room.ID, &room.CreatorID, &room.CreatorName, &room.Title, &room.Tags,
		&room.RoomMode, &room.IsLocked, &room.IsLive, &room.ImageURL, &room.Genres,
		&moviesJSON, &room.StartedAt, &room.EndedAt, &room.CreatedAt,
	}
	if total != nil {
		dest = append(dest, &room.ParticipantCount, total)
	} else {
		dest = append(dest, &room.ParticipantCount)
	}
	if err := row.Scan(dest...); err != nil {
		return err
	}
	if len(moviesJSON) > 0 {
		if err := json.Unmarshal(moviesJSON, &room.Movies); err != nil {
			return fmt.Errorf("unmarshal movies: %w", err)
		}
	}
	if room.Movies == nil {
		room.Movies = []models.Movie{}
	}
	return nil
}
