package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgerrcode"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
)

type UserStore struct {
	pool *pgxpool.Pool
}

func (s *UserStore) Create(ctx context.Context, user *models.User) error {
	user.ID = uuid.New()
	user.CreatedAt = time.Now()

	_, err := s.pool.Exec(ctx,
		`INSERT INTO users (id, email, display_name, avatar_url, provider, provider_id, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		user.ID, user.Email, user.DisplayName, user.AvatarURL, user.Provider, user.ProviderID, user.CreatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == pgerrcode.UniqueViolation {
			if pgErr.ConstraintName == "users_email_key" {
				return fmt.Errorf("email already registered")
			}
			return fmt.Errorf("provider account already registered")
		}
		return err
	}
	return nil
}

func (s *UserStore) FindByProvider(ctx context.Context, provider, providerID string) (*models.User, error) {
	return scanUser(s.pool.QueryRow(ctx,
		`SELECT id, email, display_name, avatar_url, provider, provider_id, created_at
		 FROM users WHERE provider = $1 AND provider_id = $2`,
		provider, providerID,
	))
}

func (s *UserStore) FindByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	return scanUser(s.pool.QueryRow(ctx,
		`SELECT id, email, display_name, avatar_url, provider, provider_id, created_at
		 FROM users WHERE id = $1`,
		id,
	))
}

func (s *UserStore) Update(ctx context.Context, user *models.User) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE users SET display_name = $2, avatar_url = $3 WHERE id = $1`,
		user.ID, user.DisplayName, user.AvatarURL,
	)
	return err
}

func scanUser(row pgx.Row) (*models.User, error) {
	var user models.User
	err := row.Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.AvatarURL,
		&user.Provider, &user.ProviderID, &user.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &user, nil
}
