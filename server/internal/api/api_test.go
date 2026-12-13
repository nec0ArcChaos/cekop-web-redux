package api

import (
	"bytes"
	"os"
	"testing"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

func TestEveryRouteHasAnAccessRule(t *testing.T) {
	routes := 0
	for path, item := range New(nil).OpenAPI().Paths {
		for _, route := range []*huma.Operation{item.Get, item.Post, item.Put, item.Patch, item.Delete, item.Head, item.Options, item.Trace} {
			if route == nil {
				continue
			}
			routes++
			if !auth.HasAccessRule(route) {
				t.Errorf("%s %s does not say who may use it", route.Method, path)
			}
		}
	}
	if routes == 0 {
		t.Error("found no routes")
	}
}

func TestDescriptionIsCurrent(t *testing.T) {
	want, err := Description()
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
