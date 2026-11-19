package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
)

type SessionStore struct {
	pool *pgxpool.Pool
}

func (s *SessionStore) Set(ctx context.Context, token string, user *models.User, ttl time.Duration) error {
	expires := time.Now().Add(ttl)
	_, err := s.pool.Exec(ctx,
		`INSERT INTO sessions (token, user_id, expires_at)
		 VALUES ($1, $2, $3)
		 ON CONFLICT (token) DO UPDATE
		 SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at`,
		token, user.ID, expires,
	)
	return err
}

// Get joins sessions to users at read time, so profile updates propagate to
// existing sessions instead of serving the snapshot captured at login.
func (s *SessionStore) Get(ctx context.Context, token string) (*models.User, error) {
	user, err := scanUser(s.pool.QueryRow(ctx,
		`SELECT u.id, u.email, u.display_name, u.avatar_url, u.provider, u.provider_id, u.created_at
		 FROM sessions s
		 JOIN users u ON u.id = s.user_id
		 WHERE s.token = $1 AND s.expires_at > now()`,
		token,
	))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("session not found or expired")
		}
		return nil, err
	}
	return user, nil
}

func (s *SessionStore) Delete(ctx context.Context, token string) error {
	_, err := s.pool.Exec(ctx, `DELETE FROM sessions WHERE token = $1`, token)
	return err
}

func (s *SessionStore) Exists(ctx context.Context, token string) (bool, error) {
	var exists bool
	err := s.pool.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM sessions WHERE token = $1 AND expires_at > now())`,
		token,
	).Scan(&exists)
	return exists, err
}
