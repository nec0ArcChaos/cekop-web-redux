// Package httpserver sets up the HTTP server and the routes that do not belong
// to a feature.
package httpserver

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"time"
)

func New(db Pinger) *http.Server {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", health(db))

	return &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       time.Minute,
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Error("write response", "error", err)
	}
}
