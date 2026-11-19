package websocket

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/rooms"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type WSHandler struct {
	hub *Hub
	pg  *postgres.Store
}

func NewWSHandler(pg *postgres.Store, chat *redis.Store, closer *rooms.Closer) *WSHandler {
	writer := NewChatWriter(chat.Chat)
	go writer.Run()
	hub := NewHub(pg, writer, closer)
	go hub.Run()
	return &WSHandler{hub: hub, pg: pg}
}

// BroadcastRoom delivers an event to the room's connected clients, skipping
// the client whose user id is excluded (usually the host who triggered it).
func (h *WSHandler) BroadcastRoom(roomID, excludeUserID string, message any) {
	h.hub.Broadcast <- &RoomMessage{
		RoomID:  roomID,
		Message: message,
		Exclude: excludeUserID,
	}
}

// DisconnectUser closes the user's sockets in a room. Joining another room
// calls it to evict the user from wherever they were.
func (h *WSHandler) DisconnectUser(roomID, userID string) bool {
	return h.hub.DisconnectUser(roomID, userID)
}

func (h *WSHandler) HandleRoom(w http.ResponseWriter, r *http.Request) {
	user := middleware.UserFrom(r)

	roomID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	room, err := h.pg.Rooms.FindByID(r.Context(), roomID)
	if err != nil {
		httpx.WriteJSON(w, http.StatusNotFound, models.ErrorResponse{Error: "not_found"})
		return
	}
	if !room.IsLive {
		httpx.WriteJSON(w, http.StatusForbidden, models.ErrorResponse{Error: "room_closed"})
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	client := &Client{
		Hub:    h.hub,
		Conn:   conn,
		UserID: user.ID.String(),
		RoomID: roomID.String(),
		Send:   make(chan []byte, 256),
	}

	h.hub.Register <- client

	go client.WritePump()
	go client.ReadPump()
}
