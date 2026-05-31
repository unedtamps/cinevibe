package postgres

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nedo/cine-vibe-backend/internal/models"
)

type UserStore struct {
	pool *pgxpool.Pool
}

func (s *UserStore) Create(ctx context.Context, user *models.User) error {
	user.ID = uuid.New()
	user.CreatedAt = time.Now()
	if user.AvatarURL == "" {
		user.AvatarURL = ""
	}

	_, err := s.pool.Exec(ctx,
		`INSERT INTO users (id, email, display_name, avatar_url, provider, provider_id, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		user.ID, user.Email, user.DisplayName, user.AvatarURL, user.Provider, user.ProviderID, user.CreatedAt,
	)
	return err
}

func (s *UserStore) FindByProvider(ctx context.Context, provider, providerID string) (*models.User, error) {
	row := s.pool.QueryRow(ctx,
		`SELECT id, email, display_name, avatar_url, provider, provider_id, created_at
		 FROM users WHERE provider = $1 AND provider_id = $2`,
		provider, providerID,
	)

	var u models.User
	err := row.Scan(&u.ID, &u.Email, &u.DisplayName, &u.AvatarURL, &u.Provider, &u.ProviderID, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *UserStore) FindByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	row := s.pool.QueryRow(ctx,
		`SELECT id, email, display_name, avatar_url, provider, provider_id, created_at
		 FROM users WHERE id = $1`,
		id,
	)

	var u models.User
	err := row.Scan(&u.ID, &u.Email, &u.DisplayName, &u.AvatarURL, &u.Provider, &u.ProviderID, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *UserStore) Update(ctx context.Context, user *models.User) error {
	_, err := s.pool.Exec(ctx,
		`UPDATE users SET display_name = $2, avatar_url = $3 WHERE id = $1`,
		user.ID, user.DisplayName, user.AvatarURL,
	)
	return err
}
