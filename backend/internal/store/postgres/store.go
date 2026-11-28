package postgres

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"strings"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/pgx/v5"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed migrations/*.sql
var migrationsFS embed.FS

type Store struct {
	Pool     *pgxpool.Pool
	Sessions *SessionStore
	Presence *PresenceStore
	Users    *UserStore
	Rooms    *RoomStore
	Chat     *ChatStore
}

func New(ctx context.Context, dsn string) (*Store, error) {
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, fmt.Errorf("parse dsn: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("postgres ping: %w", err)
	}

	s := &Store{Pool: pool}
	s.Sessions = &SessionStore{pool: pool}
	s.Presence = &PresenceStore{pool: pool}
	s.Users = &UserStore{pool: pool}
	s.Rooms = NewRoomStore(pool, s.Presence, s.Users)
	s.Chat = &ChatStore{pool: pool}
	return s, nil
}

func (s *Store) Close() error {
	s.Pool.Close()
	return nil
}

// RunMigrations applies every embedded up-migration. ErrNoChange means the
// schema is already current. Migrations are embedded so the standalone
// binary carries its own schema, including inside the e2e image.
func RunMigrations(dsn string) error {
	// pgxpool speaks postgres://, while golang-migrate's pgx/v5 driver
	// registers under the pgx5:// scheme.
	migrateDSN := dsn
	if after, ok := strings.CutPrefix(dsn, "postgres://"); ok {
		migrateDSN = "pgx5://" + after
	} else if after, ok := strings.CutPrefix(dsn, "postgresql://"); ok {
		migrateDSN = "pgx5://" + after
	}

	source, err := iofs.New(migrationsFS, "migrations")
	if err != nil {
		return fmt.Errorf("open migrations: %w", err)
	}
	defer source.Close()

	m, err := migrate.NewWithSourceInstance("iofs", source, migrateDSN)
	if err != nil {
		return fmt.Errorf("init migrations: %w", err)
	}
	defer m.Close()

	if err := m.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("run migrations: %w", err)
	}
	return nil
}

// TruncateAll wipes every table. Test harnesses call it for a clean slate.
func (s *Store) TruncateAll(ctx context.Context) error {
	_, err := s.Pool.Exec(ctx, `TRUNCATE users, sessions, rooms, room_participants, room_speakers, room_hand_raises, user_presence, rate_limits, room_chat_messages CASCADE`)
	return err
}
