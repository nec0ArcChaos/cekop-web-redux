// Package gateway is the part of the server that the public website talks to.
// It runs on a port of its own, so that only this part has to be reachable from
// the internet. It can do two things: show which days can be booked, and take in
// a request for a reservation, see internal/reservations/website.go.
package gateway

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/reservations"
)

// New serves the gateway. Browsers may only use it on the website, which is at
// one of the origins.
func New(db *pgxpool.Pool, origins []string) *http.Server {
	return &http.Server{
		Handler:           Handler(db, origins),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       time.Minute,
		MaxHeaderBytes:    32 << 10,
	}
}

// Handler answers the requests that come in through the gateway.
func Handler(db *pgxpool.Pool, origins []string) http.Handler {
	return protect(API(db).Adapter(), origins, newLimits(time.Now))
}

// API returns the routes of the gateway.
func API(db *pgxpool.Pool) huma.API {
	config := huma.DefaultConfig("Cerita Kopi gateway", "1.0.0")
	// Nobody on the internet needs a description of what the server can do.
	config.OpenAPIPath = ""
	config.DocsPath = ""
	config.SchemasPath = ""
	config.CreateHooks = nil

	api := humago.New(http.NewServeMux(), config)
	reservations.NewService(db).RegisterWebsite(api)
	return api
}

// protect is what every request has to get past before it reaches a route. The
// limits come after the origin, so that the website can read why it has to wait.
func protect(api http.Handler, origins []string, limits *limits) http.Handler {
	checked := allowOrigins(origins, limits.apply(api))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		header := w.Header()
		header.Set("Cache-Control", "no-store")
		header.Set("X-Content-Type-Options", "nosniff")
		header.Add("Vary", "Origin")
		checked.ServeHTTP(w, r)
	})
}

// allowOrigins lets the website use the gateway in a browser, and refuses every
// other website: otherwise any page could send requests in the name of whoever
// visits it. Requests without an origin do not come from a browser.
func allowOrigins(origins []string, next http.Handler) http.Handler {
	allowed := make(map[string]bool, len(origins))
	for _, origin := range origins {
		allowed[origin] = true
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if origin := r.Header.Get("Origin"); origin != "" {
			if !allowed[strings.ToLower(origin)] {
				writeError(w, http.StatusForbidden, "Website ini tidak bisa mengirim reservasi ke Cerita Kopi.")
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}
		// Before it sends JSON, a browser asks whether the website may do that.
		if r.Method == http.MethodOptions {
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
			w.Header().Set("Access-Control-Max-Age", "7200")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// writeError answers the way the routes do when something is wrong.
func writeError(w http.ResponseWriter, status int, detail string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(apierror.New(status, detail)); err != nil {
		slog.Error("write response", "error", err)
	}
}
