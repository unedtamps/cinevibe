package redis

import (
	"context"
	"fmt"

	"github.com/nedo/cine-vibe-backend/config"
	"github.com/redis/go-redis/v9"
)

type Store struct {
	Client   *redis.Client
	Sessions *SessionStore
	Presence *PresenceStore
	Users    *UserStore
	Rooms    *RoomStore
}

func New(ctx context.Context, cfg config.RedisConfig) (*Store, error) {
	rdb := redis.NewClient(&redis.Options{
		Addr:     cfg.Addr,
		Password: cfg.Password,
		DB:       cfg.DB,
	})

	if err := rdb.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("redis ping: %w", err)
	}

	s := &Store{Client: rdb}
	s.Sessions = &SessionStore{client: rdb}
	s.Presence = &PresenceStore{client: rdb}
	s.Users = &UserStore{client: rdb}
	s.Rooms = NewRoomStore(rdb, s.Presence, s.Users)
	return s, nil
}

func (s *Store) Close() error {
	return s.Client.Close()
}
