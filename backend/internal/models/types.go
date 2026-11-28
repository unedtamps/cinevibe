package models

import (
	"errors"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

type User struct {
	ID          uuid.UUID `json:"id"`
	Email       string    `json:"email"`
	DisplayName string    `json:"display_name"`
	AvatarURL   string    `json:"avatar_url"`
	Provider    string    `json:"provider"`
	ProviderID  string    `json:"-"`
	CreatedAt   time.Time `json:"created_at"`
}

type Room struct {
	ID        uuid.UUID  `json:"id"`
	CreatorID uuid.UUID  `json:"creator_id"`
	Title     string     `json:"title"`
	Tags      []string   `json:"tags"`
	RoomMode  string     `json:"room_mode"`
	IsLocked  bool       `json:"is_locked"`
	IsLive    bool       `json:"is_live"`
	ImageURL  string     `json:"image_url"`
	Genres    []string   `json:"genres"`
	StartedAt *time.Time `json:"started_at,omitempty"`
	EndedAt   *time.Time `json:"ended_at,omitempty"`
	CreatedAt time.Time  `json:"created_at"`

	// Joined fields
	ParticipantCount int     `json:"participant_count,omitempty"`
	CreatorName      string  `json:"creator_name,omitempty"`
	Movies           []Movie `json:"movies,omitempty"`
}

type Movie struct {
	ID          uuid.UUID `json:"id"`
	RoomID      uuid.UUID `json:"room_id"`
	TMDBID      int       `json:"tmdb_id"`
	Title       string    `json:"title"`
	PosterPath  string    `json:"poster_path"`
	ReleaseDate string    `json:"release_date"`
	GenreIDs    []int     `json:"genre_ids"`
	CreatedAt   time.Time `json:"created_at"`
}

type Participant struct {
	UserID      uuid.UUID `json:"user_id"`
	DisplayName string    `json:"display_name"`
	AvatarURL   string    `json:"avatar_url"`
	Role        string    `json:"role"`
	IsMuted     bool      `json:"is_muted"`
	IsSpeaking  bool      `json:"is_speaking"`
	HandRaised  bool      `json:"hand_raised"`
	JoinedAt    time.Time `json:"joined_at"`
}

type RoomState struct {
	Room         Room          `json:"room"`
	Participants []Participant `json:"participants"`
}

type ChatMessage struct {
	ID          uuid.UUID `json:"id"`
	RoomID      uuid.UUID `json:"room_id"`
	UserID      uuid.UUID `json:"user_id"`
	DisplayName string    `json:"display_name"`
	Content     string    `json:"content"`
	SentAt      time.Time `json:"sent_at"`
}

func (m ChatMessage) Validate() error {
	if utf8.RuneCountInString(m.Content) == 0 {
		return errors.New("content is required")
	}
	if utf8.RuneCountInString(m.Content) > 500 {
		return errors.New("content must be at most 500 characters")
	}
	return nil
}

type ChatHistoryResponse struct {
	Messages []ChatMessage `json:"messages"`
}

type CreateMovieRequest struct {
	TMDBID      int    `json:"tmdb_id"`
	Title       string `json:"title"`
	PosterPath  string `json:"poster_path"`
	ReleaseDate string `json:"release_date"`
	GenreIDs    []int  `json:"genre_ids"`
}

type CreateRoomRequest struct {
	Title    string               `json:"title"`
	Tags     []string             `json:"tags"`
	RoomMode string               `json:"room_mode"`
	Movies   []CreateMovieRequest `json:"movies"`
}

func (m CreateMovieRequest) validate() error {
	if m.TMDBID == 0 {
		return errors.New("tmdb_id is required")
	}
	if m.Title == "" {
		return errors.New("title is required")
	}
	return nil
}

func (r CreateRoomRequest) Validate() error {
	if r.Title == "" {
		return errors.New("title is required")
	}
	if utf8.RuneCountInString(r.Title) > 60 {
		return errors.New("title must be at most 60 characters")
	}
	if len(r.Tags) > 50 {
		return errors.New("tags must be at most 50 items")
	}
	if r.RoomMode != "open" && r.RoomMode != "controlled" {
		return errors.New("room_mode must be open or controlled")
	}
	if len(r.Movies) == 0 {
		return errors.New("at least one movie is required")
	}
	if len(r.Movies) > 50 {
		return errors.New("movies must be at most 50 items")
	}
	for _, m := range r.Movies {
		if err := m.validate(); err != nil {
			return err
		}
	}
	return nil
}

type RoomResponse struct {
	Room Room `json:"room"`
}

type RoomsResponse struct {
	Rooms []Room `json:"rooms"`
	Total int    `json:"total"`
}

type AuthResponse struct {
	Token        string `json:"token"`
	User         User   `json:"user"`
	LiveKitToken string `json:"livekit_token,omitempty"`
}

type JoinRoomResponse struct {
	Token        string `json:"token"`
	LiveKitToken string `json:"livekit_token"`
}

type ErrorResponse struct {
	Error   string `json:"error"`
	Message string `json:"message,omitempty"`
}

type TMDBSearchMovie struct {
	ID           int     `json:"id"`
	Title        string  `json:"title"`
	PosterPath   *string `json:"poster_path"`
	BackdropPath *string `json:"backdrop_path,omitempty"`
	ReleaseDate  string  `json:"release_date"`
	GenreIDs     []int   `json:"genre_ids"`
	Overview     string  `json:"overview"`
	VoteAverage  float64 `json:"vote_average"`
}

type MoviesSearchResponse struct {
	Movies []TMDBSearchMovie `json:"movies"`
}

// WebSocket message types

type WSMessage struct {
	Type    string      `json:"type"`
	RoomID  string      `json:"room_id,omitempty"`
	Token   string      `json:"token,omitempty"`
	Payload interface{} `json:"payload,omitempty"`
}

type ParticipantEvent struct {
	UserID      uuid.UUID `json:"user_id"`
	DisplayName string    `json:"display_name"`
	AvatarURL   string    `json:"avatar_url"`
	Role        string    `json:"role"`
	IsMuted     bool      `json:"is_muted"`
	IsSpeaking  bool      `json:"is_speaking"`
	HandRaised  bool      `json:"hand_raised"`
}

type RoomStateEvent struct {
	Room         Room               `json:"room"`
	Participants []ParticipantEvent `json:"participants"`
}

type ControlEvent struct {
	UserID     uuid.UUID `json:"user_id"`
	Action     string    `json:"action"`
	TargetID   uuid.UUID `json:"target_id,omitempty"`
	TargetRole string    `json:"target_role,omitempty"`
}

type ErrorEvent struct {
	Message string `json:"message"`
}
