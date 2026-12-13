package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
)

func TestRouteWithoutAccessRuleIsRefused(t *testing.T) {
	api := humago.New(http.NewServeMux(), huma.DefaultConfig("Test", "1"))
	api.UseMiddleware(NewService(nil).CheckAccess(api))

	called := false
	route := huma.Operation{OperationID: "forgotten", Method: http.MethodGet, Path: "/forgotten"}
	huma.Register(api, route, func(context.Context, *struct{}) (*struct{}, error) {
		called = true
		return nil, nil
	})

	answer := httptest.NewRecorder()
	api.Adapter().ServeHTTP(answer, httptest.NewRequest(http.MethodGet, "/forgotten", nil))
	if called || answer.Code != http.StatusInternalServerError {
		t.Errorf("called = %v, status = %d", called, answer.Code)
	}
}
