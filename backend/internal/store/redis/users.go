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

type UserStore struct {
	client *redis.Client
}

func (s *UserStore) Create(ctx context.Context, user *models.User) error {
	user.ID = uuid.New()
	user.CreatedAt = time.Now()

	emailKey := userEmailKey(user.Email)
	ok, err := s.client.SetNX(ctx, emailKey, user.ID.String(), 0).Result()
	if err != nil {
		return err
	}
	if !ok {
		return fmt.Errorf("email already registered")
	}

	providerKey := userProviderKey(user.Provider, user.ProviderID)
	ok, err = s.client.SetNX(ctx, providerKey, user.ID.String(), 0).Result()
	if err != nil || !ok {
		s.client.Del(ctx, emailKey)
		if err != nil {
			return err
		}
		return fmt.Errorf("provider account already registered")
	}

	if err := s.save(ctx, user); err != nil {
		s.client.Del(ctx, emailKey)
		s.client.Del(ctx, providerKey)
		return err
	}
	return nil
}

func (s *UserStore) FindByProvider(ctx context.Context, provider, providerID string) (*models.User, error) {
	idStr, err := s.client.Get(ctx, userProviderKey(provider, providerID)).Result()
	if err != nil {
		return nil, err
	}
	id, err := uuid.Parse(idStr)
	if err != nil {
		return nil, err
	}
	return s.FindByID(ctx, id)
}

func (s *UserStore) FindByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	data, err := s.client.Get(ctx, userKey(id)).Bytes()
	if err != nil {
		return nil, err
	}
	var user models.User
	if err := json.Unmarshal(data, &user); err != nil {
		return nil, err
	}
	return &user, nil
}

func (s *UserStore) Update(ctx context.Context, user *models.User) error {
	return s.save(ctx, user)
}

func (s *UserStore) save(ctx context.Context, user *models.User) error {
	data, err := json.Marshal(user)
	if err != nil {
		return fmt.Errorf("marshal user: %w", err)
	}
	return s.client.Set(ctx, userKey(user.ID), data, 0).Err()
}

func userKey(id uuid.UUID) string {
	return fmt.Sprintf("user:%s", id)
}

func userEmailKey(email string) string {
	return fmt.Sprintf("user:email:%s", email)
}

func userProviderKey(provider, providerID string) string {
	return fmt.Sprintf("user:provider:%s:%s", provider, providerID)
}
