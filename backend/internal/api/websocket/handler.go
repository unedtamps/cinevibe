package websocket

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/gorilla/websocket"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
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
	rd  *redis.Store
}

func NewWSHandler(pg *postgres.Store, rd *redis.Store) *WSHandler {
	hub := NewHub(pg, rd)
	go hub.Run()
	return &WSHandler{hub: hub, pg: pg, rd: rd}
}

func (h *WSHandler) HandleRoom(w http.ResponseWriter, r *http.Request) {
	user := middleware.UserFrom(r)

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	client := &Client{
		Hub:    h.hub,
		Conn:   conn,
		UserID: user.ID.String(),
		RoomID: chi.URLParam(r, "id"),
		Send:   make(chan []byte, 256),
	}

	h.hub.Register <- client

	go client.WritePump()
	go client.ReadPump()
}
