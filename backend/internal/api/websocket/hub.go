package websocket

import (
	"context"
	"encoding/json"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/rooms"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
)

// emptyRoomGrace cushions a hard disconnect (refresh, flaky network): an
// empty room only closes if nobody rejoins within this window.
const emptyRoomGrace = 3 * time.Second

type Hub struct {
	sync.RWMutex
	Rooms  map[string]map[*Client]bool
	pg     *postgres.Store
	chat   *ChatWriter
	closer *rooms.Closer

	Register   chan *Client
	Unregister chan *Client
	Broadcast  chan *RoomMessage
}

type RoomMessage struct {
	RoomID  string
	Message interface{}
	Exclude string
}

func NewHub(pg *postgres.Store, chat *ChatWriter, closer *rooms.Closer) *Hub {
	return &Hub{
		Rooms:      make(map[string]map[*Client]bool),
		pg:         pg,
		chat:       chat,
		closer:     closer,
		Register:   make(chan *Client),
		Unregister: make(chan *Client),
		Broadcast:  make(chan *RoomMessage, 256),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.Register:
			h.Lock()
			if _, ok := h.Rooms[client.RoomID]; !ok {
				h.Rooms[client.RoomID] = make(map[*Client]bool)
			}
			h.Rooms[client.RoomID][client] = true
			h.Unlock()

			go h.broadcastParticipantJoined(client)

		case client := <-h.Unregister:
			h.Lock()
			if clients, ok := h.Rooms[client.RoomID]; ok {
				if _, exists := clients[client]; exists {
					delete(clients, client)
					close(client.Send)
					if len(clients) == 0 {
						delete(h.Rooms, client.RoomID)
					}
				}
			}
			h.Unlock()

			go h.broadcastParticipantLeft(client)

		case rm := <-h.Broadcast:
			h.RLock()
			clients := h.Rooms[rm.RoomID]
			h.RUnlock()

			data, _ := json.Marshal(rm.Message)
			for client := range clients {
				if client.UserID == rm.Exclude {
					continue
				}
				select {
				case client.Send <- data:
				default:
				}
			}
		}
	}
}

func (h *Hub) ProcessMessage(c *Client, msg models.WSMessage) {
	switch msg.Type {
	case "hand_raise":
		h.handleHandRaise(c)
	case "hand_lower":
		h.handleHandLower(c)
	case "request_speak":
		h.handleRequestSpeak(c)
	case "give_mic":
		h.handleGiveMic(c, msg)
	case "take_mic":
		h.handleTakeMic(c, msg)
	case "make_master":
		h.handleMakeMaster(c, msg)
	case "chat_message":
		h.handleChatMessage(c, msg)
	case "leave_room":
		h.Unregister <- c
	case "ping":
		c.SendJSON(map[string]string{"type": "pong"})
	}
}

func (h *Hub) handleHandRaise(c *Client) {
	roomUID, userUID := parseUUIDs(c)
	h.pg.Presence.AddHandRaise(context.Background(), roomUID, userUID)

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":    "hand_raised",
			"user_id": c.UserID,
		},
	}
}

func (h *Hub) handleHandLower(c *Client) {
	roomUID, userUID := parseUUIDs(c)
	h.pg.Presence.RemoveHandRaise(context.Background(), roomUID, userUID)

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":    "hand_lowered",
			"user_id": c.UserID,
		},
	}
}

func (h *Hub) handleRequestSpeak(c *Client) {
	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":    "speak_requested",
			"user_id": c.UserID,
		},
	}
}

func (h *Hub) handleGiveMic(c *Client, msg models.WSMessage) {
	payload, ok := msg.Payload.(map[string]interface{})
	if !ok {
		return
	}
	targetID, _ := payload["target_id"].(string)
	if targetID == "" {
		return
	}

	roomUID, _ := parseUUIDs(c)
	targetUID, err := uuid.Parse(targetID)
	if err != nil {
		return
	}

	h.pg.Presence.AddSpeaker(context.Background(), roomUID, targetUID)
	h.pg.Presence.RemoveHandRaise(context.Background(), roomUID, targetUID)

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":       "mic_granted",
			"user_id":    targetID,
			"by_user_id": c.UserID,
		},
	}
}

func (h *Hub) handleTakeMic(c *Client, msg models.WSMessage) {
	payload, ok := msg.Payload.(map[string]interface{})
	if !ok {
		return
	}
	targetID, _ := payload["target_id"].(string)
	if targetID == "" {
		return
	}

	roomUID, _ := parseUUIDs(c)
	targetUID, err := uuid.Parse(targetID)
	if err != nil {
		return
	}

	h.pg.Presence.RemoveSpeaker(context.Background(), roomUID, targetUID)

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":       "mic_revoked",
			"user_id":    targetID,
			"by_user_id": c.UserID,
		},
	}
}

func (h *Hub) handleMakeMaster(c *Client, msg models.WSMessage) {
	payload, ok := msg.Payload.(map[string]interface{})
	if !ok {
		return
	}
	targetID, _ := payload["target_id"].(string)
	if targetID == "" {
		return
	}

	roomUID, userUID := parseUUIDs(c)
	targetUID, err := uuid.Parse(targetID)
	if err != nil {
		return
	}

	ctx := context.Background()

	// Validate: only current master can transfer
	role, err := h.pg.Rooms.GetParticipantRole(ctx, roomUID, userUID)
	if err != nil || role != "master" {
		return
	}

	// Demote old master to listener
	h.pg.Rooms.SetParticipantRole(ctx, roomUID, userUID, "listener")
	// Promote target to master
	h.pg.Rooms.SetParticipantRole(ctx, roomUID, targetUID, "master")
	// Update room creator
	h.pg.Rooms.SetCreator(ctx, roomUID, targetUID)

	// Revoke old master's mic and clear presence
	h.pg.Presence.RemoveSpeaker(ctx, roomUID, userUID)
	h.pg.Presence.RemoveHandRaise(ctx, roomUID, userUID)

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":     "role_changed",
			"user_id":  targetID,
			"new_role": "master",
		},
	}

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":    "mic_revoked",
			"user_id": c.UserID,
		},
	}

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":     "role_changed",
			"user_id":  c.UserID,
			"new_role": "listener",
		},
	}
}

func (h *Hub) broadcastParticipantJoined(c *Client) {
	roomUID, _ := parseUUIDs(c)
	ctx := context.Background()

	participants, _ := h.pg.Rooms.GetParticipants(ctx, roomUID)
	var joinedParticipant *models.Participant
	for _, p := range participants {
		if p.UserID.String() == c.UserID {
			cp := p
			joinedParticipant = &cp
			break
		}
	}

	if joinedParticipant != nil {
		h.Broadcast <- &RoomMessage{
			RoomID: c.RoomID,
			Message: map[string]interface{}{
				"type":        "participant_joined",
				"participant": joinedParticipant,
			},
			Exclude: c.UserID,
		}
	}

	state := h.buildRoomState(roomUID)
	c.SendJSON(map[string]interface{}{
		"type":  "room_state",
		"state": state,
	})
}

// DisconnectUser closes every socket the user has in the room and reports
// whether any were connected. Joining another room evicts the old room's
// sockets, so a stale tab cannot keep talking into a room it already left.
func (h *Hub) DisconnectUser(roomID, userID string) bool {
	h.RLock()
	var clients []*Client
	for client := range h.Rooms[roomID] {
		if client.UserID == userID {
			clients = append(clients, client)
		}
	}
	h.RUnlock()

	for _, client := range clients {
		h.Unregister <- client
	}
	return len(clients) > 0
}

func (h *Hub) broadcastParticipantLeft(c *Client) {
	roomUID, userUID := parseUUIDs(c)
	ctx := context.Background()

	// A dropped socket and an explicit HTTP leave both end up here. Presence
	// still holding the user means this is a live departure; the HTTP path
	// removed presence first and already sent its own notice.
	_, presenceErr := h.pg.Rooms.GetParticipantRole(ctx, roomUID, userUID)
	wasParticipant := presenceErr == nil

	h.pg.Presence.RemoveParticipant(ctx, roomUID, userUID)
	h.pg.Presence.ClearUserPresence(ctx, userUID)

	h.Broadcast <- &RoomMessage{
		RoomID: c.RoomID,
		Message: map[string]interface{}{
			"type":    "participant_left",
			"user_id": c.UserID,
		},
	}

	room, err := h.pg.Rooms.FindByID(ctx, roomUID)
	if err != nil || !room.IsLive {
		return
	}

	count, err := h.pg.Presence.GetParticipantCount(ctx, roomUID)
	if err != nil {
		return
	}

	// An empty room has nobody left to talk to; close it once the reconnect
	// window passes so a refresh does not end it.
	if count == 0 {
		go h.closeWhenEmpty(roomUID)
		return
	}

	if wasParticipant && room.CreatorID == userUID {
		h.Broadcast <- &RoomMessage{
			RoomID:  c.RoomID,
			Message: rooms.MasterLeftEvent(),
		}
	}
}

func (h *Hub) closeWhenEmpty(roomID uuid.UUID) {
	time.Sleep(emptyRoomGrace)

	count, err := h.pg.Presence.GetParticipantCount(context.Background(), roomID)
	if err != nil || count > 0 {
		return // someone rejoined, the room lives on
	}

	_, _ = h.closer.Close(context.Background(), roomID)
}

func (h *Hub) buildRoomState(roomUID uuid.UUID) *models.RoomState {
	ctx := context.Background()

	room, err := h.pg.Rooms.FindByID(ctx, roomUID)
	if err != nil {
		return nil
	}

	participants, _ := h.pg.Rooms.GetParticipants(ctx, roomUID)
	speakers, _ := h.pg.Presence.GetSpeakers(ctx, roomUID)
	handRaises, _ := h.pg.Presence.GetHandRaises(ctx, roomUID)

	speakerSet := make(map[string]bool)
	for _, s := range speakers {
		speakerSet[s] = true
	}
	handSet := make(map[string]bool)
	for _, hr := range handRaises {
		handSet[hr] = true
	}

	var result []models.Participant
	for _, p := range participants {
		p.IsMuted = p.Role == "listener"
		p.IsSpeaking = speakerSet[p.UserID.String()]
		p.HandRaised = handSet[p.UserID.String()]
		result = append(result, p)
	}

	return &models.RoomState{Room: *room, Participants: result}
}

func (h *Hub) GetRoomParticipants(roomID string) int {
	h.RLock()
	defer h.RUnlock()
	if clients, ok := h.Rooms[roomID]; ok {
		return len(clients)
	}
	return 0
}

func parseUUIDs(c *Client) (uuid.UUID, uuid.UUID) {
	roomUID, _ := uuid.Parse(c.RoomID)
	userUID, _ := uuid.Parse(c.UserID)
	return roomUID, userUID
}
