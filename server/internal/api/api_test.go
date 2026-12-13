package api_test

import (
	"bytes"
	"net/http"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/api"
	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/auth"
)

// routes returns every route, for example "GET /me".
func routes(t *testing.T) map[string]*huma.Operation {
	t.Helper()
	found := map[string]*huma.Operation{}
	for path, item := range api.New(nil).OpenAPI().Paths {
		for _, route := range []*huma.Operation{item.Get, item.Post, item.Put, item.Patch, item.Delete, item.Head, item.Options, item.Trace} {
			if route != nil {
				found[route.Method+" "+path] = route
			}
		}
	}
	if len(found) == 0 {
		t.Fatal("found no routes")
	}
	return found
}

func TestEveryRouteHasAnAccessRule(t *testing.T) {
	for name, route := range routes(t) {
		if !auth.HasAccessRule(route) {
			t.Errorf("%s does not say who may use it", name)
		}
	}
}

// A new route that needs no permission has to be added here, so that nobody
// opens one up by accident.
func TestRoutesAreRefusedWithoutPermission(t *testing.T) {
	t.Parallel()
	forEveryone := []string{"POST /login"}
	forEmployees := []string{"POST /logout", "GET /me", "PUT /me/password"}

	app := apitest.Start(t)
	app.Exec(`INSERT INTO roles (name) VALUES ('Magang')`)
	app.Exec(`INSERT INTO employees (name, username, password_hash, role_id)
		SELECT 'Rafi', 'rafi', password_hash, (SELECT id FROM roles WHERE name = 'Magang') FROM employees`)
	visitor, trainee := app.Device(), app.LoggedIn("rafi", apitest.Password)

	for name := range routes(t) {
		method, path, _ := strings.Cut(name, " ")
		path = strings.ReplaceAll(path, "{id}", "1")
		if slices.Contains(forEveryone, name) {
			continue
		}
		if got := visitor.Send(method, path, nil); got.Status != http.StatusUnauthorized {
			t.Errorf("%s without logging in = %d %s", name, got.Status, got.Body)
		}
		if slices.Contains(forEmployees, name) {
			continue
		}
		if got := trainee.Send(method, path, nil); got.Status != http.StatusForbidden {
			t.Errorf("%s without permission = %d %s", name, got.Status, got.Body)
		}
	}
}

func TestDescriptionIsCurrent(t *testing.T) {
	want, err := api.Description()
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile("../../../packages/api/openapi.json")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Error("packages/api is behind the server, run pnpm generate")
	}
}
