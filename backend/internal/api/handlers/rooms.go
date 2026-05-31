package handlers

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/nedo/cine-vibe-backend/config"
	"github.com/nedo/cine-vibe-backend/internal/api/middleware"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/store/postgres"
	"github.com/nedo/cine-vibe-backend/internal/store/redis"
	"github.com/nedo/cine-vibe-backend/internal/webrtc"
)

type RoomHandler struct {
	cfg     *config.Config
	pg      *postgres.Store
	rd      *redis.Store
	lk      *webrtc.LiveKitService
}

func NewRoomHandler(cfg *config.Config, pg *postgres.Store, rd *redis.Store, lk *webrtc.LiveKitService) *RoomHandler {
	return &RoomHandler{cfg: cfg, pg: pg, rd: rd, lk: lk}
}

func (h *RoomHandler) Create(c *gin.Context) {
	var req models.CreateRoomRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}

	user := middleware.GetUser(c)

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

	genres := postgres.GenreIDsToNames(allGenreIDs)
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

	if err := h.pg.Rooms.Create(c.Request.Context(), room); err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "create_failed", Message: err.Error()})
		return
	}

	_, err := h.lk.GenerateToken(user.ID, room.ID, user.DisplayName, true)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "livekit_token_failed"})
		return
	}

	c.JSON(http.StatusCreated, models.RoomResponse{
		Room: *room,
	})
}

func (h *RoomHandler) List(c *gin.Context) {
	search := c.Query("search")
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	offset, _ := strconv.Atoi(c.DefaultQuery("offset", "0"))

	rooms, total, err := h.pg.Rooms.ListLive(c.Request.Context(), search, limit, offset)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "list_failed"})
		return
	}

	if rooms == nil {
		rooms = []models.Room{}
	}

	c.JSON(http.StatusOK, models.RoomsResponse{Rooms: rooms, Total: total})
}

func (h *RoomHandler) Get(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	room, err := h.pg.Rooms.FindByID(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, models.ErrorResponse{Error: "not_found"})
		return
	}

	c.JSON(http.StatusOK, models.RoomResponse{Room: *room})
}

func (h *RoomHandler) Join(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.GetUser(c)
	room, err := h.pg.Rooms.FindByID(c.Request.Context(), id)
	if err != nil {
		c.JSON(http.StatusNotFound, models.ErrorResponse{Error: "room_not_found"})
		return
	}

	if room.IsLocked {
		c.JSON(http.StatusForbidden, models.ErrorResponse{Error: "room_locked"})
		return
	}

	isMaster := room.CreatorID == user.ID
	role := "listener"
	if isMaster {
		role = "master"
	}

	if err := h.pg.Rooms.AddParticipant(c.Request.Context(), id, user.ID, role); err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "join_failed"})
		return
	}

	if !room.IsLive && isMaster {
		h.pg.Rooms.SetLive(c.Request.Context(), id, true)
	}

	h.rd.Presence.AddParticipant(c.Request.Context(), id, user.ID, role)
	h.rd.Presence.SetUserRoom(c.Request.Context(), user.ID, id)

	lkToken, err := h.lk.GenerateToken(user.ID, id, user.DisplayName, isMaster)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "livekit_token_failed"})
		return
	}

	c.JSON(http.StatusOK, models.JoinRoomResponse{
		Token:        middleware.GetToken(c),
		LiveKitToken: lkToken,
	})
}

func (h *RoomHandler) Leave(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.GetUser(c)
	h.pg.Rooms.RemoveParticipant(c.Request.Context(), id, user.ID)
	h.rd.Presence.RemoveParticipant(c.Request.Context(), id, user.ID)
	h.rd.Presence.ClearUserPresence(c.Request.Context(), user.ID)

	c.JSON(http.StatusOK, gin.H{"message": "left"})
}

func (h *RoomHandler) SetMode(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.GetUser(c)
	room, err := h.pg.Rooms.FindByID(c.Request.Context(), id)
	if err != nil || room.CreatorID != user.ID {
		c.JSON(http.StatusForbidden, models.ErrorResponse{Error: "not_master"})
		return
	}

	var req struct {
		Mode string `json:"mode" binding:"oneof=open controlled"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}

	h.pg.Rooms.SetMode(c.Request.Context(), id, req.Mode)
	c.JSON(http.StatusOK, gin.H{"mode": req.Mode})
}

func (h *RoomHandler) SetLock(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.GetUser(c)
	room, err := h.pg.Rooms.FindByID(c.Request.Context(), id)
	if err != nil || room.CreatorID != user.ID {
		c.JSON(http.StatusForbidden, models.ErrorResponse{Error: "not_master"})
		return
	}

	var req struct {
		Locked bool `json:"locked"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: err.Error()})
		return
	}

	h.pg.Rooms.SetLocked(c.Request.Context(), id, req.Locked)
	c.JSON(http.StatusOK, gin.H{"locked": req.Locked})
}

func (h *RoomHandler) Close(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "invalid_id"})
		return
	}

	user := middleware.GetUser(c)
	room, err := h.pg.Rooms.FindByID(c.Request.Context(), id)
	if err != nil || room.CreatorID != user.ID {
		c.JSON(http.StatusForbidden, models.ErrorResponse{Error: "not_master"})
		return
	}

	h.pg.Rooms.SetLive(c.Request.Context(), id, false)
	h.rd.Presence.DeleteRoom(c.Request.Context(), id)

	c.JSON(http.StatusOK, gin.H{"message": "room closed"})
}

func (h *RoomHandler) MyRooms(c *gin.Context) {
	user := middleware.GetUser(c)
	rooms, err := h.pg.Rooms.ListByUser(c.Request.Context(), user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, models.ErrorResponse{Error: "list_failed"})
		return
	}
	if rooms == nil {
		rooms = []models.Room{}
	}
	c.JSON(http.StatusOK, models.RoomsResponse{Rooms: rooms, Total: len(rooms)})
}
