package redis

import (
	"context"
	"encoding/json"

	"github.com/redis/go-redis/v9"
)

type PubSubStore struct {
	client *redis.Client
}

func (s *PubSubStore) Publish(ctx context.Context, channel string, msg interface{}) error {
	data, err := json.Marshal(msg)
	if err != nil {
		return err
	}
	return s.client.Publish(ctx, channel, data).Err()
}

func (s *PubSubStore) Subscribe(ctx context.Context, channels ...string) *redis.PubSub {
	return s.client.Subscribe(ctx, channels...)
}
