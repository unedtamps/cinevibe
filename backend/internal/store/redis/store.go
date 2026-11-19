package redis

import (
	"context"
	"fmt"

	"github.com/redis/go-redis/v9"
)

// Store holds the Redis-backed stores. Redis is the chat history store only;
// PostgreSQL stays the system of record for everything else.
type Store struct {
	Client *redis.Client
	Chat   *ChatStore
}

func New(ctx context.Context, addr, password string) (*Store, error) {
	client := redis.NewClient(&redis.Options{
		Addr:     addr,
		Password: password,
		DB:       0,
	})

	if err := client.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("redis ping: %w", err)
	}

	s := &Store{Client: client}
	s.Chat = &ChatStore{client: client}
	return s, nil
}

func (s *Store) Close() error {
	return s.Client.Close()
}

// FlushDB wipes the current database. Test harnesses call it for a clean slate.
func (s *Store) FlushDB(ctx context.Context) error {
	return s.Client.FlushDB(ctx).Err()
}
