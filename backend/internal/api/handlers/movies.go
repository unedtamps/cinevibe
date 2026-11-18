package handlers

import (
	"net/http"
	"strings"

	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/tmdb"
	"github.com/nedo/cine-vibe-backend/pkg/httpx"
)

type MovieHandler struct {
	tmdb *tmdb.Client
}

func NewMovieHandler(tmdbClient *tmdb.Client) *MovieHandler {
	return &MovieHandler{tmdb: tmdbClient}
}

func (h *MovieHandler) Search(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	if query == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: "q is required"})
		return
	}

	results, err := h.tmdb.SearchMovies(r.Context(), query)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadGateway, models.ErrorResponse{Error: "tmdb_search_failed", Message: err.Error()})
		return
	}

	if results == nil {
		results = []tmdb.Movie{}
	}

	movies := make([]models.TMDBSearchMovie, len(results))
	for i, m := range results {
		movies[i] = models.TMDBSearchMovie{
			ID:          m.ID,
			Title:       m.Title,
			PosterPath:  m.PosterPath,
			ReleaseDate: m.ReleaseDate,
			GenreIDs:    m.GenreIDs,
			Overview:    m.Overview,
			VoteAverage: m.VoteAverage,
		}
	}

	httpx.WriteJSON(w, http.StatusOK, models.MoviesSearchResponse{Movies: movies})
}
