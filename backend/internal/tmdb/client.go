package tmdb

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"sync"
	"time"
)

const popularCacheTTL = 15 * time.Minute

type Client struct {
	apiKey  string
	baseURL string
	http    *http.Client

	popularMu        sync.RWMutex
	popularCache     []Movie
	popularExpiresAt time.Time
}

func NewClient(apiKey, baseURL string) *Client {
	return &Client{
		apiKey:  apiKey,
		baseURL: baseURL,
		http:    &http.Client{Timeout: 5 * time.Second},
	}
}

func (c *Client) Enabled() bool {
	return c.apiKey != ""
}

type Movie struct {
	ID           int     `json:"id"`
	Title        string  `json:"title"`
	PosterPath   *string `json:"poster_path"`
	BackdropPath *string `json:"backdrop_path,omitempty"`
	ReleaseDate  string  `json:"release_date"`
	GenreIDs     []int   `json:"genre_ids"`
	Overview     string  `json:"overview"`
	VoteAverage  float64 `json:"vote_average"`
}

type movieListResponse struct {
	Results []Movie `json:"results"`
}

func (c *Client) doMovieList(ctx context.Context, path string, params url.Values) ([]Movie, error) {
	if !c.Enabled() {
		return nil, fmt.Errorf("tmdb: API key not configured")
	}

	endpoint := fmt.Sprintf("%s%s", c.baseURL, path)
	if len(params) > 0 {
		endpoint += "?" + params.Encode()
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("tmdb: build request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Accept", "application/json")

	res, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("tmdb: request failed: %w", err)
	}
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("tmdb: upstream status %d", res.StatusCode)
	}

	var body movieListResponse
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		return nil, fmt.Errorf("tmdb: decode response: %w", err)
	}

	return body.Results, nil
}

func (c *Client) SearchMovies(ctx context.Context, query string) ([]Movie, error) {
	params := url.Values{}
	params.Set("query", query)
	params.Set("include_adult", "false")
	params.Set("language", "en-US")
	params.Set("page", "1")
	return c.doMovieList(ctx, "/search/movie", params)
}

func (c *Client) PopularMovies(ctx context.Context) ([]Movie, error) {
	c.popularMu.RLock()
	if len(c.popularCache) > 0 && time.Now().Before(c.popularExpiresAt) {
		cached := make([]Movie, len(c.popularCache))
		copy(cached, c.popularCache)
		c.popularMu.RUnlock()
		return cached, nil
	}
	c.popularMu.RUnlock()

	params := url.Values{}
	params.Set("language", "en-US")
	params.Set("page", "1")

	results, err := c.doMovieList(ctx, "/movie/popular", params)
	if err != nil {
		return nil, err
	}

	filtered := make([]Movie, 0, 10)
	for _, m := range results {
		if (m.BackdropPath != nil && *m.BackdropPath != "") || (m.PosterPath != nil && *m.PosterPath != "") {
			filtered = append(filtered, m)
			if len(filtered) >= 10 {
				break
			}
		}
	}

	c.popularMu.Lock()
	c.popularCache = filtered
	c.popularExpiresAt = time.Now().Add(popularCacheTTL)
	c.popularMu.Unlock()

	out := make([]Movie, len(filtered))
	copy(out, filtered)
	return out, nil
}
