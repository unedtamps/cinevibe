package handlers

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/nedo/cine-vibe-backend/internal/models"
	"github.com/nedo/cine-vibe-backend/internal/tmdb"
)

type MovieHandler struct {
	tmdb *tmdb.Client
}

func NewMovieHandler(tmdbClient *tmdb.Client) *MovieHandler {
	return &MovieHandler{tmdb: tmdbClient}
}

func (h *MovieHandler) Search(c *gin.Context) {
	query := strings.TrimSpace(c.Query("q"))
	if query == "" {
		c.JSON(http.StatusBadRequest, models.ErrorResponse{Error: "validation", Message: "q is required"})
		return
	}

	results, err := h.tmdb.SearchMovies(c.Request.Context(), query)
	if err != nil {
		c.JSON(http.StatusBadGateway, models.ErrorResponse{Error: "tmdb_search_failed", Message: err.Error()})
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

	c.JSON(http.StatusOK, models.MoviesSearchResponse{Movies: movies})
}
