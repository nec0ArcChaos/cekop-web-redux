package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

type pingFunc func(ctx context.Context) error

func (f pingFunc) Ping(ctx context.Context) error { return f(ctx) }

func TestHealth(t *testing.T) {
	tests := map[string]struct {
		pingErr    error
		wantStatus int
		wantBody   healthResponse
	}{
		"database reachable": {
			wantStatus: http.StatusOK,
			wantBody:   healthResponse{Status: "ok", Database: "connected"},
		},
		"database down": {
			pingErr:    errors.New("connection refused"),
			wantStatus: http.StatusServiceUnavailable,
			wantBody:   healthResponse{Status: "unavailable", Database: "unreachable"},
		},
	}

	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			db := pingFunc(func(context.Context) error { return tt.pingErr })
			rec := httptest.NewRecorder()

			New(db, "/api", http.NotFoundHandler()).Handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))

			if rec.Code != tt.wantStatus {
				t.Errorf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			var body healthResponse
			if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
				t.Fatal(err)
			}
			if body != tt.wantBody {
				t.Errorf("body = %+v, want %+v", body, tt.wantBody)
			}
		})
	}
}
