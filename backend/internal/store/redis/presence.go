package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

type PresenceStore struct {
	client *redis.Client
}

const presenceTTL = 24 * time.Hour

type RoomParticipant struct {
	UserID   uuid.UUID `json:"user_id"`
	Role     string    `json:"role"`
	JoinedAt time.Time `json:"joined_at"`
}

func (s *PresenceStore) AddParticipant(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	data, err := json.Marshal(RoomParticipant{
		UserID:   userID,
		Role:     role,
		JoinedAt: time.Now(),
	})
	if err != nil {
		return fmt.Errorf("marshal participant: %w", err)
	}

	pipe := s.client.Pipeline()
	pipe.HSet(ctx, roomParticipantsKey(roomID), userID.String(), data)
	pipe.Expire(ctx, roomParticipantsKey(roomID), presenceTTL)
	_, err = pipe.Exec(ctx)
	return err
}

func (s *PresenceStore) RemoveParticipant(ctx context.Context, roomID, userID uuid.UUID) error {
	pipe := s.client.Pipeline()
	pipe.HDel(ctx, roomParticipantsKey(roomID), userID.String())
	pipe.SRem(ctx, roomSpeakersKey(roomID), userID.String())
	pipe.ZRem(ctx, roomHandRaisesKey(roomID), userID.String())
	_, err := pipe.Exec(ctx)
	return err
}

func (s *PresenceStore) GetParticipants(ctx context.Context, roomID uuid.UUID) ([]RoomParticipant, error) {
	values, err := s.client.HGetAll(ctx, roomParticipantsKey(roomID)).Result()
	if err != nil {
		return nil, err
	}

	var participants []RoomParticipant
	for _, value := range values {
		var p RoomParticipant
		if err := json.Unmarshal([]byte(value), &p); err != nil {
			continue
		}
		participants = append(participants, p)
	}
	return participants, nil
}

func (s *PresenceStore) GetParticipant(ctx context.Context, roomID, userID uuid.UUID) (*RoomParticipant, error) {
	value, err := s.client.HGet(ctx, roomParticipantsKey(roomID), userID.String()).Result()
	if err != nil {
		return nil, err
	}
	var p RoomParticipant
	if err := json.Unmarshal([]byte(value), &p); err != nil {
		return nil, err
	}
	return &p, nil
}

func (s *PresenceStore) SetParticipantRole(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	participant, err := s.GetParticipant(ctx, roomID, userID)
	if err != nil {
		return err
	}
	participant.Role = role
	data, err := json.Marshal(participant)
	if err != nil {
		return fmt.Errorf("marshal participant: %w", err)
	}
	return s.client.HSet(ctx, roomParticipantsKey(roomID), userID.String(), data).Err()
}

func (s *PresenceStore) GetParticipantCount(ctx context.Context, roomID uuid.UUID) (int64, error) {
	return s.client.HLen(ctx, roomParticipantsKey(roomID)).Result()
}

func (s *PresenceStore) AddSpeaker(ctx context.Context, roomID, userID uuid.UUID) error {
	pipe := s.client.Pipeline()
	pipe.SAdd(ctx, roomSpeakersKey(roomID), userID.String())
	pipe.Expire(ctx, roomSpeakersKey(roomID), presenceTTL)
	_, err := pipe.Exec(ctx)
	return err
}

func (s *PresenceStore) RemoveSpeaker(ctx context.Context, roomID, userID uuid.UUID) error {
	return s.client.SRem(ctx, roomSpeakersKey(roomID), userID.String()).Err()
}

func (s *PresenceStore) GetSpeakers(ctx context.Context, roomID uuid.UUID) ([]string, error) {
	return s.client.SMembers(ctx, roomSpeakersKey(roomID)).Result()
}

func (s *PresenceStore) AddHandRaise(ctx context.Context, roomID, userID uuid.UUID) error {
	pipe := s.client.Pipeline()
	pipe.ZAdd(ctx, roomHandRaisesKey(roomID), redis.Z{
		Score:  float64(time.Now().Unix()),
		Member: userID.String(),
	})
	pipe.Expire(ctx, roomHandRaisesKey(roomID), presenceTTL)
	_, err := pipe.Exec(ctx)
	return err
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

func (s *PresenceStore) ClearUserPresence(ctx context.Context, userID uuid.UUID) error {
	return s.client.Del(ctx, userPresenceKey(userID)).Err()
}

func (s *PresenceStore) DeleteRoom(ctx context.Context, roomID uuid.UUID) error {
	pipe := s.client.Pipeline()
	pipe.Del(ctx, roomParticipantsKey(roomID))
	pipe.Del(ctx, roomSpeakersKey(roomID))
	pipe.Del(ctx, roomHandRaisesKey(roomID))
	_, err := pipe.Exec(ctx)
	return err
}

func roomParticipantsKey(id uuid.UUID) string {
	return fmt.Sprintf("room:%s:participants", id)
}

func roomSpeakersKey(id uuid.UUID) string {
	return fmt.Sprintf("room:%s:speakers", id)
}

func roomHandRaisesKey(id uuid.UUID) string {
	return fmt.Sprintf("room:%s:hand_raises", id)
}

func userPresenceKey(id uuid.UUID) string {
	return fmt.Sprintf("user:%s:presence", id)
}
