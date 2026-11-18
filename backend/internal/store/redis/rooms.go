package redis

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/redis/go-redis/v9"
)

type RoomStore struct {
	client   *redis.Client
	presence *PresenceStore
	users    *UserStore
}

func NewRoomStore(client *redis.Client, presence *PresenceStore, users *UserStore) *RoomStore {
	return &RoomStore{client: client, presence: presence, users: users}
}

func (s *RoomStore) Create(ctx context.Context, room *models.Room) error {
	room.ID = uuid.New()
	room.CreatedAt = time.Now()
	room.IsLive = false

	if room.Tags == nil {
		room.Tags = []string{}
	}
	if room.Genres == nil {
		room.Genres = []string{}
	}
	if room.RoomMode == "" {
		room.RoomMode = "open"
	}

	if creator, err := s.users.FindByID(ctx, room.CreatorID); err == nil {
		room.CreatorName = creator.DisplayName
	}

	for i := range room.Movies {
		m := &room.Movies[i]
		m.ID = uuid.New()
		m.RoomID = room.ID
		m.CreatedAt = time.Now()
		if m.GenreIDs == nil {
			m.GenreIDs = []int{}
		}
	}

	if err := s.save(ctx, room); err != nil {
		return err
	}
	return s.client.SAdd(ctx, userRoomsKey(room.CreatorID), room.ID.String()).Err()
}

func (s *RoomStore) FindByID(ctx context.Context, id uuid.UUID) (*models.Room, error) {
	room, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	count, _ := s.presence.GetParticipantCount(ctx, id)
	room.ParticipantCount = int(count)
	return room, nil
}

func (s *RoomStore) ListLive(ctx context.Context, search string, limit, offset int) ([]models.Room, int, error) {
	ids, err := s.client.ZRevRange(ctx, roomsLiveKey, 0, -1).Result()
	if err != nil {
		return nil, 0, err
	}

	searchLower := strings.ToLower(search)
	rooms := make([]models.Room, 0, len(ids))
	for _, idStr := range ids {
		id, err := uuid.Parse(idStr)
		if err != nil {
			continue
		}
		room, err := s.get(ctx, id)
		if err != nil {
			continue
		}
		if searchLower != "" && !strings.Contains(strings.ToLower(room.Title), searchLower) {
			continue
		}
		count, _ := s.presence.GetParticipantCount(ctx, id)
		room.ParticipantCount = int(count)
		rooms = append(rooms, *room)
	}

	total := len(rooms)
	if offset >= len(rooms) || limit <= 0 {
		return []models.Room{}, total, nil
	}
	end := offset + limit
	if end > len(rooms) {
		end = len(rooms)
	}
	return rooms[offset:end], total, nil
}

func (s *RoomStore) ListByUser(ctx context.Context, userID uuid.UUID) ([]models.Room, error) {
	ids, err := s.client.SMembers(ctx, userRoomsKey(userID)).Result()
	if err != nil {
		return nil, err
	}

	rooms := make([]models.Room, 0, len(ids))
	for _, idStr := range ids {
		id, err := uuid.Parse(idStr)
		if err != nil {
			continue
		}
		room, err := s.get(ctx, id)
		if err != nil {
			continue
		}
		count, _ := s.presence.GetParticipantCount(ctx, id)
		room.ParticipantCount = int(count)
		rooms = append(rooms, *room)
	}

	sort.Slice(rooms, func(i, j int) bool {
		return rooms[i].CreatedAt.After(rooms[j].CreatedAt)
	})
	return rooms, nil
}

func (s *RoomStore) SetLive(ctx context.Context, id uuid.UUID, live bool) error {
	room, err := s.get(ctx, id)
	if err != nil {
		return err
	}

	if live {
		now := time.Now()
		room.IsLive = true
		room.StartedAt = &now
	} else {
		now := time.Now()
		room.IsLive = false
		room.StartedAt = nil
		room.EndedAt = &now
	}

	if err := s.save(ctx, room); err != nil {
		return err
	}

	if live {
		return s.client.ZAdd(ctx, roomsLiveKey, redis.Z{
			Score:  float64(room.CreatedAt.Unix()),
			Member: id.String(),
		}).Err()
	}
	return s.client.ZRem(ctx, roomsLiveKey, id.String()).Err()
}

func (s *RoomStore) SetLocked(ctx context.Context, id uuid.UUID, locked bool) error {
	room, err := s.get(ctx, id)
	if err != nil {
		return err
	}
	room.IsLocked = locked
	return s.save(ctx, room)
}

func (s *RoomStore) SetMode(ctx context.Context, id uuid.UUID, mode string) error {
	room, err := s.get(ctx, id)
	if err != nil {
		return err
	}
	room.RoomMode = mode
	return s.save(ctx, room)
}

func (s *RoomStore) SetCreator(ctx context.Context, roomID, creatorID uuid.UUID) error {
	room, err := s.get(ctx, roomID)
	if err != nil {
		return err
	}

	oldCreator := room.CreatorID
	room.CreatorID = creatorID
	if creator, err := s.users.FindByID(ctx, creatorID); err == nil {
		room.CreatorName = creator.DisplayName
	}
	if err := s.save(ctx, room); err != nil {
		return err
	}

	pipe := s.client.Pipeline()
	pipe.SRem(ctx, userRoomsKey(oldCreator), roomID.String())
	pipe.SAdd(ctx, userRoomsKey(creatorID), roomID.String())
	_, err = pipe.Exec(ctx)
	return err
}

func (s *RoomStore) GetParticipants(ctx context.Context, roomID uuid.UUID) ([]models.Participant, error) {
	states, err := s.presence.GetParticipants(ctx, roomID)
	if err != nil {
		return nil, err
	}

	var participants []models.Participant
	for _, state := range states {
		p := models.Participant{
			UserID:   state.UserID,
			Role:     state.Role,
			JoinedAt: state.JoinedAt,
			IsMuted:  state.Role == "listener",
		}
		if user, err := s.users.FindByID(ctx, state.UserID); err == nil {
			p.DisplayName = user.DisplayName
			p.AvatarURL = user.AvatarURL
		}
		participants = append(participants, p)
	}
	return participants, nil
}

func (s *RoomStore) GetParticipantRole(ctx context.Context, roomID, userID uuid.UUID) (string, error) {
	state, err := s.presence.GetParticipant(ctx, roomID, userID)
	if err != nil {
		return "", err
	}
	return state.Role, nil
}

func (s *RoomStore) SetParticipantRole(ctx context.Context, roomID, userID uuid.UUID, role string) error {
	return s.presence.SetParticipantRole(ctx, roomID, userID, role)
}

func (s *RoomStore) get(ctx context.Context, id uuid.UUID) (*models.Room, error) {
	data, err := s.client.Get(ctx, roomKey(id)).Bytes()
	if err != nil {
		return nil, err
	}
	var room models.Room
	if err := json.Unmarshal(data, &room); err != nil {
		return nil, fmt.Errorf("unmarshal room: %w", err)
	}
	return &room, nil
}

func (s *RoomStore) save(ctx context.Context, room *models.Room) error {
	data, err := json.Marshal(room)
	if err != nil {
		return fmt.Errorf("marshal room: %w", err)
	}
	return s.client.Set(ctx, roomKey(room.ID), data, 0).Err()
}

func roomKey(id uuid.UUID) string {
	return fmt.Sprintf("room:%s", id)
}

func userRoomsKey(id uuid.UUID) string {
	return fmt.Sprintf("user:%s:rooms", id)
}

const roomsLiveKey = "rooms:live"
