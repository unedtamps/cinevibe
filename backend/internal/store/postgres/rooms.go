package postgres

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
)

var TMDBGenres = map[int]string{
	28:    "Action",
	12:    "Adventure",
	16:    "Animation",
	35:    "Comedy",
	80:    "Crime",
	99:    "Documentary",
	18:    "Drama",
	10751: "Family",
	14:    "Fantasy",
	36:    "History",
	27:    "Horror",
	10402: "Music",
	9648:  "Mystery",
	10749: "Romance",
	878:   "Science Fiction",
	10770: "TV Movie",
	53:    "Thriller",
	10752: "War",
	37:    "Western",
}

func GenreIDsToNames(ids []int) []string {
	seen := make(map[string]bool)
	var names []string
	for _, id := range ids {
		if name, ok := TMDBGenres[id]; ok && !seen[name] {
			seen[name] = true
			names = append(names, name)
		}
	}
	if names == nil {
		names = []string{}
	}
	return names
}

type RoomStore struct {
	pool *pgxpool.Pool
}

func (s *RoomStore) Create(ctx context.Context, r *models.Room) error {
	r.ID = uuid.New()
	r.CreatedAt = time.Now()

	if r.Tags == nil {
		r.Tags = []string{}
	}
	if r.Genres == nil {
		r.Genres = []string{}
	}
	if r.RoomMode == "" {
		r.RoomMode = "open"
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	err = tx.QueryRow(ctx,
		`INSERT INTO rooms (id, creator_id, title, tags, room_mode, is_locked, is_live, image_url, genres, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, false, $7, $8, $9)
		 RETURNING id`,
		r.ID, r.CreatorID, r.Title, r.Tags, r.RoomMode, r.IsLocked, r.ImageURL, r.Genres, r.CreatedAt,
	).Scan(&r.ID)
	if err != nil {
		return fmt.Errorf("insert room: %w", err)
	}

	for i := range r.Movies {
		m := &r.Movies[i]
		m.ID = uuid.New()
		m.RoomID = r.ID
		m.CreatedAt = time.Now()
		if m.GenreIDs == nil {
			m.GenreIDs = []int{}
		}
		_, err = tx.Exec(ctx,
			`INSERT INTO room_movies (id, room_id, tmdb_id, title, poster_path, release_date, genre_ids, created_at)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
			m.ID, m.RoomID, m.TMDBID, m.Title, m.PosterPath, m.ReleaseDate, m.GenreIDs, m.CreatedAt,
		)
		if err != nil {
			return fmt.Errorf("insert movie: %w", err)
		}
	}

	return tx.Commit(ctx)
}

func (s *RoomStore) FindByID(ctx context.Context, id uuid.UUID) (*models.Room, error) {
	row := s.pool.QueryRow(ctx,
		`SELECT r.id, r.creator_id, r.title, r.tags, r.room_mode, r.is_locked, r.is_live,
		        r.image_url, r.genres, r.started_at, r.ended_at, r.created_at, u.display_name,
		        COALESCE((SELECT COUNT(*) FROM room_participants WHERE room_id = r.id AND left_at IS NULL), 0)
		 FROM rooms r
		 JOIN users u ON u.id = r.creator_id
		 WHERE r.id = $1`,
		id,
	)

	var r models.Room
	err := row.Scan(&r.ID, &r.CreatorID, &r.Title, &r.Tags, &r.RoomMode, &r.IsLocked, &r.IsLive,
		&r.ImageURL, &r.Genres, &r.StartedAt, &r.EndedAt, &r.CreatedAt, &r.CreatorName, &r.ParticipantCount)
	if err != nil {
		return nil, err
	}

	movies, err := s.FindMoviesByRoomID(ctx, id)
	if err != nil {
		return nil, err
	}
	r.Movies = movies

	return &r, nil
}

func (s *RoomStore) FindMoviesByRoomID(ctx context.Context, roomID uuid.UUID) ([]models.Movie, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT id, room_id, tmdb_id, title, poster_path, release_date, genre_ids, created_at
		 FROM room_movies WHERE room_id = $1 ORDER BY created_at ASC`,
		roomID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var movies []models.Movie
	for rows.Next() {
		var m models.Movie
		if err := rows.Scan(&m.ID, &m.RoomID, &m.TMDBID, &m.Title, &m.PosterPath, &m.ReleaseDate, &m.GenreIDs, &m.CreatedAt); err != nil {
			return nil, err
		}
		movies = append(movies, m)
	}
	if movies == nil {
		movies = []models.Movie{}
	}
	return movies, rows.Err()
}

func (s *RoomStore) ListLive(ctx context.Context, search string, limit, offset int) ([]models.Room, int, error) {
	var total int
	countRow := s.pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM rooms WHERE is_live = true AND ($1 = '' OR title ILIKE '%' || $1 || '%')`,
		search,
	)
	if err := countRow.Scan(&total); err != nil {
		return nil, 0, err
	}

	rows, err := s.pool.Query(ctx,
		`SELECT r.id, r.creator_id, r.title, r.tags, r.room_mode, r.is_locked, r.is_live,
		        r.image_url, r.genres, r.started_at, r.ended_at, r.created_at, u.display_name,
		        COALESCE((SELECT COUNT(*) FROM room_participants WHERE room_id = r.id AND left_at IS NULL), 0)
		 FROM rooms r
		 JOIN users u ON u.id = r.creator_id
		 WHERE r.is_live = true AND ($3 = '' OR r.title ILIKE '%' || $3 || '%')
		 ORDER BY r.created_at DESC
		 LIMIT $1 OFFSET $2`,
		limit, offset, search,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	return scanRooms(rows)
}

func (s *RoomStore) ListByUser(ctx context.Context, userID uuid.UUID) ([]models.Room, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT r.id, r.creator_id, r.title, r.tags, r.room_mode, r.is_locked, r.is_live,
		        r.image_url, r.genres, r.started_at, r.ended_at, r.created_at, u.display_name,
		        COALESCE((SELECT COUNT(*) FROM room_participants WHERE room_id = r.id AND left_at IS NULL), 0)
		 FROM rooms r
		 JOIN users u ON u.id = r.creator_id
		 WHERE r.creator_id = $1
		 ORDER BY r.created_at DESC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	rooms, _, err := scanRooms(rows)
	return rooms, err
}

func (s *RoomStore) SetLive(ctx context.Context, id uuid.UUID, live bool) error {
	var st *time.Time
	if live {
		now := time.Now()
		st = &now
	}
	_, err := s.pool.Exec(ctx,
		`UPDATE rooms SET is_live = $2, started_at = $3, ended_at = CASE WHEN $2 = false THEN now() ELSE ended_at END WHERE id = $1`,
		id, live, st,
	)
	return err
}

func (s *RoomStore) SetLocked(ctx context.Context, id uuid.UUID, locked bool) error {
	_, err := s.pool.Exec(ctx, `UPDATE rooms SET is_locked = $2 WHERE id = $1`, id, locked)
	return err
}

func (s *RoomStore) SetMode(ctx context.Context, id uuid.UUID, mode string) error {
	_, err := s.pool.Exec(ctx, `UPDATE rooms SET room_mode = $2 WHERE id = $1`, id, mode)
	return err
}

func (s *RoomStore) Delete(ctx context.Context, id uuid.UUID) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM rooms WHERE id = $1`, id)
	return err
}

// Participant operations

func (s *RoomStore) AddParticipant(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	_, _ = s.pool.Exec(ctx,
		`UPDATE room_participants SET left_at = now() WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL`,
		roomID, userID,
	)

	_, err := s.pool.Exec(ctx,
		`INSERT INTO room_participants (room_id, user_id, role) VALUES ($1, $2, $3)`,
		roomID, userID, role,
	)
	return err
}

func (s *RoomStore) RemoveParticipant(ctx context.Context, roomID, userID uuid.UUID) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE room_participants SET left_at = now() WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL`,
		roomID, userID,
	)
	return err
}

func (s *RoomStore) GetParticipants(ctx context.Context, roomID uuid.UUID) ([]models.Participant, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT DISTINCT ON (rp.user_id) rp.user_id, u.display_name, u.avatar_url, rp.role, rp.joined_at
		 FROM room_participants rp
		 JOIN users u ON u.id = rp.user_id
		 WHERE rp.room_id = $1 AND rp.left_at IS NULL
		 ORDER BY rp.user_id, rp.joined_at DESC`,
		roomID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var participants []models.Participant
	for rows.Next() {
		var p models.Participant
		if err := rows.Scan(&p.UserID, &p.DisplayName, &p.AvatarURL, &p.Role, &p.JoinedAt); err != nil {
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
		`SELECT role FROM room_participants WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL`,
		roomID, userID,
	).Scan(&role)
	return role, err
}

func (s *RoomStore) SetParticipantRole(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE room_participants SET role = $3 WHERE room_id = $1 AND user_id = $2 AND left_at IS NULL`,
		roomID, userID, role,
	)
	return err
}

func (s *RoomStore) SetCreator(ctx context.Context, roomID, creatorID uuid.UUID) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE rooms SET creator_id = $2 WHERE id = $1`,
		roomID, creatorID,
	)
	return err
}

func scanRooms(rows pgx.Rows) ([]models.Room, int, error) {
	var rooms []models.Room
	for rows.Next() {
		var r models.Room
		if err := rows.Scan(&r.ID, &r.CreatorID, &r.Title, &r.Tags, &r.RoomMode, &r.IsLocked, &r.IsLive,
			&r.ImageURL, &r.Genres, &r.StartedAt, &r.EndedAt, &r.CreatedAt, &r.CreatorName, &r.ParticipantCount); err != nil {
			return nil, 0, err
		}
		rooms = append(rooms, r)
	}
	return rooms, len(rooms), rows.Err()
}
