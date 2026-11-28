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

func mapTMDBMovies(results []tmdb.Movie) []models.TMDBSearchMovie {
	if results == nil {
		return []models.TMDBSearchMovie{}
	}
	movies := make([]models.TMDBSearchMovie, len(results))
	for i, m := range results {
		movies[i] = models.TMDBSearchMovie{
			ID:           m.ID,
			Title:        m.Title,
			PosterPath:   m.PosterPath,
			BackdropPath: m.BackdropPath,
			ReleaseDate:  m.ReleaseDate,
			GenreIDs:     m.GenreIDs,
			Overview:     m.Overview,
			VoteAverage:  m.VoteAverage,
		}
	}
	return movies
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

	httpx.WriteJSON(w, http.StatusOK, models.MoviesSearchResponse{Movies: mapTMDBMovies(results)})
}

func (h *MovieHandler) Popular(w http.ResponseWriter, r *http.Request) {
	results, err := h.tmdb.PopularMovies(r.Context())
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadGateway, models.ErrorResponse{Error: "tmdb_popular_failed", Message: err.Error()})
		return
	}

	w.Header().Set("Cache-Control", "public, max-age=600")
	httpx.WriteJSON(w, http.StatusOK, models.MoviesSearchResponse{Movies: mapTMDBMovies(results)})
}
