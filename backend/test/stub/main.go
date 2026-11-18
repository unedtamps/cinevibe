// Command stub serves the Google OAuth and TMDB endpoints the backend calls
// during e2e runs, so tests never reach the real services.
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"os"
)

func main() {
	addr := os.Getenv("STUB_ADDR")
	if addr == "" {
		addr = ":8081"
	}

	mux := http.NewServeMux()

	mux.HandleFunc("/google/auth", func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		redirectURI := query.Get("redirect_uri")
		state := query.Get("state")
		http.Redirect(w, r, redirectURI+"?code=e2e-code&state="+url.QueryEscape(state), http.StatusFound)
	})

	mux.HandleFunc("/google/token", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"access_token": "e2e-token",
			"token_type":   "Bearer",
			"expires_in":   3600,
		})
	})

	mux.HandleFunc("/google/userinfo", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"id":      "e2e-google-user",
			"email":   "e2e@test.local",
			"name":    "E2E User",
			"picture": "https://example.com/e2e.png",
		})
	})

	mux.HandleFunc("/tmdb/search/movie", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("query") == "" {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"results": []map[string]any{{
				"id":           7,
				"title":        "E2E Movie",
				"poster_path":  "/e2e.jpg",
				"release_date": "2024-01-01",
				"genre_ids":    []int{28},
				"overview":     "e2e overview",
				"vote_average": 8.1,
			}},
		})
	})

	log.Printf("stub listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, mux))
}
