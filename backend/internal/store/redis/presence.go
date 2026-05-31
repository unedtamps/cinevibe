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

type PresenceStore struct {
	client *redis.Client
}

const (
	presenceTTL = 24 * time.Hour
)

func (s *PresenceStore) SetRoomState(ctx context.Context, roomID uuid.UUID, state *models.RoomState) error {
	data, err := json.Marshal(state)
	if err != nil {
		return fmt.Errorf("marshal room state: %w", err)
	}
	return s.client.Set(ctx, roomStateKey(roomID), data, presenceTTL).Err()
}

func (s *PresenceStore) GetRoomState(ctx context.Context, roomID uuid.UUID) (*models.RoomState, error) {
	data, err := s.client.Get(ctx, roomStateKey(roomID)).Bytes()
	if err != nil {
		return nil, err
	}
	var state models.RoomState
	if err := json.Unmarshal(data, &state); err != nil {
		return nil, fmt.Errorf("unmarshal room state: %w", err)
	}
	return &state, nil
}

func (s *PresenceStore) SetRoomField(ctx context.Context, roomID uuid.UUID, field, value string) error {
	return s.client.HSet(ctx, roomFieldsKey(roomID), field, value).Err()
}

func (s *PresenceStore) GetRoomField(ctx context.Context, roomID uuid.UUID, field string) (string, error) {
	return s.client.HGet(ctx, roomFieldsKey(roomID), field).Result()
}

func (s *PresenceStore) AddParticipant(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	member := fmt.Sprintf("%s:%s", userID, role)
	return s.client.SAdd(ctx, roomParticipantsKey(roomID), member).Err()
}

func (s *PresenceStore) RemoveParticipant(ctx context.Context, roomID, userID uuid.UUID) error {
	pipe := s.client.Pipeline()
	pipe.SRem(ctx, roomParticipantsKey(roomID), userID.String())
	pipe.SRem(ctx, roomSpeakersKey(roomID), userID.String())
	pipe.ZRem(ctx, roomHandRaisesKey(roomID), userID.String())
	_, err := pipe.Exec(ctx)
	return err
}

func (s *PresenceStore) GetParticipants(ctx context.Context, roomID uuid.UUID) ([]string, error) {
	return s.client.SMembers(ctx, roomParticipantsKey(roomID)).Result()
}

func (s *PresenceStore) GetParticipantCount(ctx context.Context, roomID uuid.UUID) (int64, error) {
	return s.client.SCard(ctx, roomParticipantsKey(roomID)).Result()
}

func (s *PresenceStore) AddSpeaker(ctx context.Context, roomID, userID uuid.UUID) error {
	return s.client.SAdd(ctx, roomSpeakersKey(roomID), userID.String()).Err()
}

func (s *PresenceStore) RemoveSpeaker(ctx context.Context, roomID, userID uuid.UUID) error {
	return s.client.SRem(ctx, roomSpeakersKey(roomID), userID.String()).Err()
}

func (s *PresenceStore) GetSpeakers(ctx context.Context, roomID uuid.UUID) ([]string, error) {
	return s.client.SMembers(ctx, roomSpeakersKey(roomID)).Result()
}

func (s *PresenceStore) AddHandRaise(ctx context.Context, roomID, userID uuid.UUID) error {
	return s.client.ZAdd(ctx, roomHandRaisesKey(roomID), redis.Z{
		Score:  float64(time.Now().Unix()),
		Member: userID.String(),
	}).Err()
}

func (s *PresenceStore) RemoveHandRaise(ctx context.Context, roomID, userID uuid.UUID) error {
	return s.client.ZRem(ctx, roomHandRaisesKey(roomID), userID.String()).Err()
}

func (s *PresenceStore) GetHandRaises(ctx context.Context, roomID uuid.UUID) ([]string, error) {
	return s.client.ZRange(ctx, roomHandRaisesKey(roomID), 0, -1).Result()
}

func (s *PresenceStore) SetUserRoom(ctx context.Context, userID, roomID uuid.UUID) error {
	return s.client.Set(ctx, userPresenceKey(userID), roomID.String(), presenceTTL).Err()
}

func (s *PresenceStore) GetUserRoom(ctx context.Context, userID uuid.UUID) (string, error) {
	return s.client.Get(ctx, userPresenceKey(userID)).Result()
}

func (s *PresenceStore) ClearUserPresence(ctx context.Context, userID uuid.UUID) error {
	return s.client.Del(ctx, userPresenceKey(userID)).Err()
}

func (s *PresenceStore) DeleteRoom(ctx context.Context, roomID uuid.UUID) error {
	pipe := s.client.Pipeline()
	pipe.Del(ctx, roomStateKey(roomID))
	pipe.Del(ctx, roomFieldsKey(roomID))
	pipe.Del(ctx, roomParticipantsKey(roomID))
	pipe.Del(ctx, roomSpeakersKey(roomID))
	pipe.Del(ctx, roomHandRaisesKey(roomID))
	_, err := pipe.Exec(ctx)
	return err
}

func roomStateKey(id uuid.UUID) string     { return fmt.Sprintf("room:%s:state", id) }
func roomFieldsKey(id uuid.UUID) string    { return fmt.Sprintf("room:%s:fields", id) }
func roomParticipantsKey(id uuid.UUID) string { return fmt.Sprintf("room:%s:participants", id) }
func roomSpeakersKey(id uuid.UUID) string  { return fmt.Sprintf("room:%s:speakers", id) }
func roomHandRaisesKey(id uuid.UUID) string { return fmt.Sprintf("room:%s:hand_raises", id) }
func userPresenceKey(id uuid.UUID) string  { return fmt.Sprintf("user:%s:presence", id) }
