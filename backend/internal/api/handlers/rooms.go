package handlers

import (
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/rooms"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
	"github.com/nedo/cine-vibe-backend/internal/tmdb"
	"github.com/nedo/cine-vibe-backend/internal/webrtc"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
)

// RoomEvents pushes events to the websocket clients of a room and can evict a
// user's sockets when they move to another room.
type RoomEvents interface {
	BroadcastRoom(roomID, excludeUserID string, message any)
	DisconnectUser(roomID, userID string) bool
}

type RoomHandler struct {
	cfg    *config.Config
	pg     *postgres.Store
	chat   *redis.ChatStore
	lk     *webrtc.LiveKitService
	closer *rooms.Closer
	events RoomEvents
}

func NewRoomHandler(cfg *config.Config, pg *postgres.Store, chat *redis.ChatStore, lk *webrtc.LiveKitService, closer *rooms.Closer, events RoomEvents) *RoomHandler {
	return &RoomHandler{cfg: cfg, pg: pg, chat: chat, lk: lk, closer: closer, events: events}
}

func (h *RoomHandler) Create(w http.ResponseWriter, r *http.Request) {
	var req models.CreateRoomRequest
	if err := httpx.ReadJSON(r, &req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}
	if err := req.Validate(); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}

	user := middleware.UserFrom(r)

	var allGenreIDs []int
	movies := make([]models.Movie, len(req.Movies))
	for i, m := range req.Movies {
		movies[i] = models.Movie{
			TMDBID:      m.TMDBID,
			Title:       m.Title,
			PosterPath:  m.PosterPath,
			ReleaseDate: m.ReleaseDate,
			GenreIDs:    m.GenreIDs,
		}
		allGenreIDs = append(allGenreIDs, m.GenreIDs...)
	}

	genres := tmdb.GenreIDsToNames(allGenreIDs)
	imageURL := ""
	if len(req.Movies) > 0 && req.Movies[0].PosterPath != "" {
		imageURL = "https://image.tmdb.org/t/p/w500" + req.Movies[0].PosterPath
	}

	room := &models.Room{
		CreatorID: user.ID,
		Title:     req.Title,
		Tags:      req.Tags,
		RoomMode:  req.RoomMode,
		ImageURL:  imageURL,
		Genres:    genres,
		Movies:    movies,
	}

	if err := h.pg.Rooms.Create(r.Context(), room); err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "create_failed", Message: err.Error()})
		return
	}

	_, err := h.lk.GenerateToken(user.ID, room.ID, user.DisplayName, true)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "livekit_token_failed"})
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, models.RoomResponse{
		Room: *room,
	})
}

func (h *RoomHandler) List(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	search := q.Get("search")
	limit, _ := strconv.Atoi(withDefault(q.Get("limit"), "20"))
	offset, _ := strconv.Atoi(withDefault(q.Get("offset"), "0"))

	rooms, total, err := h.pg.Rooms.ListLive(r.Context(), search, limit, offset)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "list_failed"})
		return
	}

	if rooms == nil {
		rooms = []models.Room{}
	}

	httpx.WriteJSON(w, http.StatusOK, models.RoomsResponse{Rooms: rooms, Total: total})
}

func (h *RoomHandler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	room, err := h.pg.Rooms.FindByID(r.Context(), id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusNotFound, models.ErrorResponse{Error: "not_found"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, models.RoomResponse{Room: *room})
}

func (h *RoomHandler) Join(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.UserFrom(r)
	room, err := h.pg.Rooms.FindByID(r.Context(), id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusNotFound, models.ErrorResponse{Error: "room_not_found"})
		return
	}

	isMaster := room.CreatorID == user.ID

	if !room.IsLive && !isMaster {
		httpx.WriteJSON(w, http.StatusForbidden, models.ErrorResponse{Error: "room_closed"})
		return
	}

	if room.IsLocked {
		httpx.WriteJSON(w, http.StatusForbidden, models.ErrorResponse{Error: "room_locked"})
		return
	}

	// One room per user: joining here means leaving every other room first.
	// This runs after the checks above, so a failed join never costs the user
	// the room they are already in.
	if oldRooms, err := h.pg.Presence.EvictFromOtherRooms(r.Context(), user.ID, id); err == nil {
		for _, oldRoom := range oldRooms {
			kicked := h.events.DisconnectUser(oldRoom.String(), user.ID.String())
			if !kicked {
				h.events.BroadcastRoom(oldRoom.String(), user.ID.String(),
					map[string]any{"type": "participant_left", "user_id": user.ID.String()})
			}

			count, countErr := h.pg.Presence.GetParticipantCount(r.Context(), oldRoom)
			if countErr != nil {
				continue
			}
			if count == 0 {
				_, _ = h.closer.Close(r.Context(), oldRoom)
				continue
			}
			if old, err := h.pg.Rooms.FindByID(r.Context(), oldRoom); err == nil && old.CreatorID == user.ID {
				h.events.BroadcastRoom(oldRoom.String(), user.ID.String(), rooms.MasterLeftEvent())
			}
		}
	}

	role := "listener"
	if isMaster {
		role = "master"
	}

	if err := h.pg.Presence.AddParticipant(r.Context(), id, user.ID, role); err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "join_failed"})
		return
	}

	if !room.IsLive && isMaster {
		h.pg.Rooms.SetLive(r.Context(), id, true)
	}

	h.pg.Presence.SetUserRoom(r.Context(), user.ID, id)

	lkToken, err := h.lk.GenerateToken(user.ID, id, user.DisplayName, isMaster)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "livekit_token_failed"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, models.JoinRoomResponse{
		Token:        middleware.TokenFrom(r),
		LiveKitToken: lkToken,
	})
}

func (h *RoomHandler) Leave(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.UserFrom(r)
	room, roomErr := h.pg.Rooms.FindByID(r.Context(), id)

	h.pg.Presence.RemoveParticipant(r.Context(), id, user.ID)
	h.pg.Presence.ClearUserPresence(r.Context(), user.ID)

	// The room outlives its host: leaving only ends it when nobody remains.
	if roomErr == nil && room.IsLive {
		if count, err := h.pg.Presence.GetParticipantCount(r.Context(), id); err == nil {
			if count == 0 {
				_, _ = h.closer.Close(r.Context(), id)
			} else if room.CreatorID == user.ID {
				h.events.BroadcastRoom(id.String(), user.ID.String(), rooms.MasterLeftEvent())
			}
		}
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"message": "left"})
}

func (h *RoomHandler) SetMode(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.UserFrom(r)
	room, err := h.pg.Rooms.FindByID(r.Context(), id)
	if err != nil || room.CreatorID != user.ID {
		httpx.WriteJSON(w, http.StatusForbidden, models.ErrorResponse{Error: "not_master"})
		return
	}

	var req struct {
		Mode string `json:"mode"`
	}
	if err := httpx.ReadJSON(r, &req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}
	if req.Mode != "open" && req.Mode != "controlled" {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: "mode must be open or controlled"})
		return
	}

	h.pg.Rooms.SetMode(r.Context(), id, req.Mode)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"mode": req.Mode})
}

func (h *RoomHandler) SetLock(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.UserFrom(r)
	room, err := h.pg.Rooms.FindByID(r.Context(), id)
	if err != nil || room.CreatorID != user.ID {
		httpx.WriteJSON(w, http.StatusForbidden, models.ErrorResponse{Error: "not_master"})
		return
	}

	var req struct {
		Locked bool `json:"locked"`
	}
	if err := httpx.ReadJSON(r, &req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}

	h.pg.Rooms.SetLocked(r.Context(), id, req.Locked)
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"locked": req.Locked})
}

func (h *RoomHandler) Close(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.UserFrom(r)
	room, err := h.pg.Rooms.FindByID(r.Context(), id)
	if err != nil || room.CreatorID != user.ID {
		httpx.WriteJSON(w, http.StatusForbidden, models.ErrorResponse{Error: "not_master"})
		return
	}

	closed, err := h.closer.Close(r.Context(), id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "close_failed"})
		return
	}
	if closed {
		h.events.BroadcastRoom(id.String(), user.ID.String(),
			rooms.ClosedEvent(rooms.ReasonClosed, "The host closed the room."))
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"message": "room closed"})
}

func (h *RoomHandler) MyRooms(w http.ResponseWriter, r *http.Request) {
	user := middleware.UserFrom(r)
	rooms, err := h.pg.Rooms.ListByUser(r.Context(), user.ID)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "list_failed"})
		return
	}
	if rooms == nil {
		rooms = []models.Room{}
	}
	httpx.WriteJSON(w, http.StatusOK, models.RoomsResponse{Rooms: rooms, Total: len(rooms)})
}

func (h *RoomHandler) ChatHistory(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	limit, _ := strconv.Atoi(withDefault(r.URL.Query().Get("limit"), "50"))
	if limit < 1 {
		limit = 50
	}

	messages, err := h.chat.Recent(r.Context(), id, limit)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, models.ErrorResponse{Error: "chat_failed"})
		return
	}
	if messages == nil {
		messages = []models.ChatMessage{}
	}

	httpx.WriteJSON(w, http.StatusOK, models.ChatHistoryResponse{Messages: messages})
}

func withDefault(value, fallback string) string {
	if value == "" {
		return fallback
	}
	return value
}
