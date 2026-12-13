package httpserver

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAPIRefusesOtherWebsites(t *testing.T) {
	api := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) })
	server := New(pingFunc(func(context.Context) error { return nil }), "/api", api)

	tests := map[string]struct {
		method string
		header map[string]string
		want   int
	}{
		"change from the back office": {http.MethodPost, map[string]string{"Sec-Fetch-Site": "same-origin"}, http.StatusNoContent},
		"change from another website": {http.MethodPost, map[string]string{"Sec-Fetch-Site": "cross-site"}, http.StatusForbidden},
		"old browser, other website":  {http.MethodPost, map[string]string{"Origin": "https://example.org"}, http.StatusForbidden},
		"reading":                     {http.MethodGet, map[string]string{"Sec-Fetch-Site": "same-origin"}, http.StatusNoContent},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			request := httptest.NewRequest(tt.method, "/api/login", nil)
			for key, value := range tt.header {
				request.Header.Set(key, value)
			}
			answer := httptest.NewRecorder()
			server.Handler.ServeHTTP(answer, request)

			if answer.Code != tt.want {
				t.Errorf("status = %d, want %d", answer.Code, tt.want)
			}
			if answer.Code == http.StatusNoContent && answer.Header().Get("Cache-Control") != "no-store" {
				t.Error("the response may be cached")
			}
		})
	}
}
