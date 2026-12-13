// Package httpserver sets up the HTTP server and the routes that do not belong
// to a feature.
package httpserver

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"time"
)

// New serves the API under prefix.
func New(db Pinger, prefix string, api http.Handler) *http.Server {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", health(db))
	mux.Handle(prefix+"/", protect(api))

	return &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       time.Minute,
	}
}

// protect refuses changes sent from other websites, and keeps responses out of
// caches because they contain personal data.
func protect(api http.Handler) http.Handler {
	private := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		api.ServeHTTP(w, r)
	})
	return http.NewCrossOriginProtection().Handler(private)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Error("write response", "error", err)
	}
}
