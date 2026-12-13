package apierror_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"

	"ceritakopi/server/internal/platform/apierror"
)

type input struct {
	Body struct {
		Password string `json:"password" minLength:"10"`
	}
}

func TestErrorsDoNotLeak(t *testing.T) {
	tests := map[string]struct {
		body       string
		handlerErr error
		wantStatus int
		wantBody   string
	}{
		"invalid input is not repeated": {
			body:       `{"password":"rahasia"}`,
			wantStatus: http.StatusUnprocessableEntity,
			wantBody:   `{"status":422,"detail":"Ada isian yang belum benar.","fields":[{"name":"password","message":"Minimal 10 karakter."}]}`,
		},
		"unexpected error stays in the log": {
			body:       `{"password":"rahasia sekali"}`,
			handlerErr: errors.New("password authentication failed for user"),
			wantStatus: http.StatusInternalServerError,
			wantBody:   `{"status":500,"detail":"Ada gangguan di server. Coba lagi sebentar lagi."}`,
		},
		"own error is shown": {
			body:       `{"password":"rahasia sekali"}`,
			handlerErr: apierror.New(http.StatusConflict, "Username sudah dipakai."),
			wantStatus: http.StatusConflict,
			wantBody:   `{"status":409,"detail":"Username sudah dipakai."}`,
		},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			config := huma.DefaultConfig("Test", "1")
			config.CreateHooks = nil
			api := humago.New(http.NewServeMux(), config)
			huma.Post(api, "/test", func(context.Context, *input) (*struct{}, error) { return nil, tt.handlerErr })

			answer := httptest.NewRecorder()
			api.Adapter().ServeHTTP(answer, httptest.NewRequest(http.MethodPost, "/test", strings.NewReader(tt.body)))
			if got := strings.TrimSpace(answer.Body.String()); answer.Code != tt.wantStatus || got != tt.wantBody {
				t.Errorf("got %d %s, want %d %s", answer.Code, got, tt.wantStatus, tt.wantBody)
			}
		})
	}
}
