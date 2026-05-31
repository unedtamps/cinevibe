package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/redis/go-redis/v9"
)

type SessionStore struct {
	client *redis.Client
}

func (s *SessionStore) Set(ctx context.Context, token string, user *models.User, ttl time.Duration) error {
	data, err := json.Marshal(user)
	if err != nil {
		return fmt.Errorf("marshal user: %w", err)
	}
	return s.client.Set(ctx, sessionKey(token), data, ttl).Err()
}

func (s *SessionStore) Get(ctx context.Context, token string) (*models.User, error) {
	data, err := s.client.Get(ctx, sessionKey(token)).Bytes()
	if err != nil {
		return nil, err
	}
	var user models.User
	if err := json.Unmarshal(data, &user); err != nil {
		return nil, fmt.Errorf("unmarshal user: %w", err)
	}
	return &user, nil
}

func (s *SessionStore) Delete(ctx context.Context, token string) error {
	return s.client.Del(ctx, sessionKey(token)).Err()
}

func (s *SessionStore) Exists(ctx context.Context, token string) (bool, error) {
	val, err := s.client.Exists(ctx, sessionKey(token)).Result()
	return val > 0, err
}

func sessionKey(token string) string {
	return fmt.Sprintf("session:%s", token)
}
