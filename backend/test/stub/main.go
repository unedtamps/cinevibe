// Command stub serves the Google OAuth and TMDB endpoints the backend calls
// during e2e runs, so tests never reach the real services.
package main

import (
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
)

// identitySuffix maps an authorize hint (?user=two) through the code and
// access token, so one stub can sign in more than one participant.
func identitySuffix(code string) string {
	return strings.TrimPrefix(code, "e2e-code")
}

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

		code := "e2e-code"
		if user := query.Get("user"); user != "" {
			code += "-" + user
		}

		http.Redirect(w, r, redirectURI+"?code="+code+"&state="+url.QueryEscape(state), http.StatusFound)
	})

	mux.HandleFunc("/google/token", func(w http.ResponseWriter, r *http.Request) {
		_ = r.ParseForm()
		suffix := identitySuffix(r.PostFormValue("code"))

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"access_token": "e2e-token" + suffix,
			"token_type":   "Bearer",
			"expires_in":   3600,
		})
	})

	mux.HandleFunc("/google/userinfo", func(w http.ResponseWriter, r *http.Request) {
		suffix := identitySuffix(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer e2e-token"))

		identity := map[string]any{
			"id":      "e2e-google-user",
			"email":   "e2e@test.local",
			"name":    "E2E User",
			"picture": "https://example.com/e2e.png",
		}
		if suffix != "" {
			identity = map[string]any{
				"id":      "e2e-google-user" + suffix,
				"email":   "e2e" + suffix + "@test.local",
				"name":    "E2E User " + strings.TrimPrefix(suffix, "-"),
				"picture": "https://example.com/e2e.png",
			}
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(identity)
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
