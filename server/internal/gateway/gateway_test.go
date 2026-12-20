package gateway

import (
	"maps"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/danielgtaylor/huma/v2"
)

const website = "https://website.test"

// fakeRoute stands in for the routes, which need a database.
var fakeRoute = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusNoContent)
})

// send makes a request from this computer, as cloudflared does. The visitor is
// who Cloudflare says sent it.
func send(handler http.Handler, method, path, visitor string, header map[string]string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, path, nil)
	request.RemoteAddr = "127.0.0.1:50000"
	request.Header.Set("CF-Connecting-IP", visitor)
	for key, value := range header {
		request.Header.Set(key, value)
	}
	answer := httptest.NewRecorder()
	handler.ServeHTTP(answer, request)
	return answer
}

// Anything that is added here can be used by everyone on the internet.
func TestOnlyTheRoutesOfTheWebsite(t *testing.T) {
	var found []string
	for path, item := range API(nil).OpenAPI().Paths {
		for _, route := range []*huma.Operation{item.Get, item.Post, item.Put, item.Patch, item.Delete, item.Head, item.Options, item.Trace} {
			if route != nil {
				found = append(found, route.Method+" "+path)
			}
		}
	}
	slices.Sort(found)
	want := []string{"GET /reservations/availability", "POST /reservations"}
	if !slices.Equal(found, want) {
		t.Errorf("routes = %v, want %v", found, want)
	}
}

func TestNothingElseIsServed(t *testing.T) {
	handler := protect(API(nil).Adapter(), []string{website}, newLimits(time.Now))
	for _, path := range []string{"/openapi.json", "/openapi.yaml", "/docs", "/schemas/Availability.json", "/api/me", "/healthz"} {
		if got := send(handler, http.MethodGet, path, "203.0.113.7", nil); got.Code != http.StatusNotFound {
			t.Errorf("GET %s = %d %s", path, got.Code, got.Body)
		}
	}
}

func TestOtherWebsitesAreRefused(t *testing.T) {
	origins := []string{website, "http://localhost:3000"}
	preflight := map[string]string{"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"}

	tests := map[string]struct {
		method string
		origin string
		want   int
		allow  string
	}{
		"the website":                 {http.MethodPost, website, http.StatusNoContent, website},
		"the website in development":  {http.MethodGet, "http://localhost:3000", http.StatusNoContent, "http://localhost:3000"},
		"the website in capitals":     {http.MethodPost, "HTTPS://Website.Test", http.StatusNoContent, "HTTPS://Website.Test"},
		"not from a browser":          {http.MethodPost, "", http.StatusNoContent, ""},
		"another website":             {http.MethodPost, "https://example.org", http.StatusForbidden, ""},
		"another port":                {http.MethodGet, "http://localhost:3001", http.StatusForbidden, ""},
		"a page without an address":   {http.MethodPost, "null", http.StatusForbidden, ""},
		"the website asks first":      {http.MethodOptions, website, http.StatusNoContent, website},
		"another website asks first":  {http.MethodOptions, "https://example.org", http.StatusForbidden, ""},
		"the website over plain HTTP": {http.MethodPost, "http://website.test", http.StatusForbidden, ""},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			header := map[string]string{"Origin": tt.origin}
			if tt.method == http.MethodOptions {
				maps.Copy(header, preflight)
			}
			handler := protect(fakeRoute, origins, newLimits(time.Now))
			got := send(handler, tt.method, "/reservations", "203.0.113.7", header)

			if got.Code != tt.want {
				t.Errorf("status = %d %s, want %d", got.Code, got.Body, tt.want)
			}
			if allowed := got.Header().Get("Access-Control-Allow-Origin"); allowed != tt.allow {
				t.Errorf("allowed origin = %q, want %q", allowed, tt.allow)
			}
			if got.Code == http.StatusForbidden && !strings.Contains(got.Body.String(), `"detail":"Website ini tidak bisa`) {
				t.Errorf("body = %s", got.Body)
			}
			// The answer differs per website, so a cache must keep them apart.
			if got.Header().Get("Vary") != "Origin" || got.Header().Get("Cache-Control") != "no-store" {
				t.Errorf("headers = %v", got.Header())
			}
		})
	}

	header := map[string]string{"Origin": website}
	maps.Copy(header, preflight)
	handler := protect(fakeRoute, origins, newLimits(time.Now))
	got := send(handler, http.MethodOptions, "/reservations", "203.0.113.7", header)
	for key, want := range map[string]string{
		"Access-Control-Allow-Methods": "GET, POST",
		"Access-Control-Allow-Headers": "Content-Type",
		"Access-Control-Max-Age":       "7200",
	} {
		if value := got.Header().Get(key); value != want {
			t.Errorf("%s = %q, want %q", key, value, want)
		}
	}
}

func TestVisitorsAreLimited(t *testing.T) {
	now := time.Date(2026, 12, 19, 10, 0, 0, 0, time.UTC)
	handler := protect(fakeRoute, []string{website}, newLimits(func() time.Time { return now }))
	sendFrom := func(method, visitor string) *httptest.ResponseRecorder {
		t.Helper()
		return send(handler, method, "/reservations", visitor, map[string]string{"Origin": website})
	}

	for i := range 5 {
		if got := sendFrom(http.MethodPost, "203.0.113.7"); got.Code != http.StatusNoContent {
			t.Fatalf("request %d = %d", i+1, got.Code)
		}
	}
	refused := sendFrom(http.MethodPost, "203.0.113.7")
	if refused.Code != http.StatusTooManyRequests || refused.Header().Get("Retry-After") != "720" ||
		!strings.Contains(refused.Body.String(), "Kamu sudah beberapa kali mengirim") {
		t.Errorf("the sixth = %d %v %s", refused.Code, refused.Header(), refused.Body)
	}
	// Or else the browser would keep the reason from the website.
	if allowed := refused.Header().Get("Access-Control-Allow-Origin"); allowed != website {
		t.Errorf("the website cannot read why: allowed origin = %q", allowed)
	}
	if got := sendFrom(http.MethodPost, "198.51.100.9"); got.Code != http.StatusNoContent {
		t.Errorf("someone else = %d", got.Code)
	}
	// Looking is counted apart from sending.
	if got := sendFrom(http.MethodGet, "203.0.113.7"); got.Code != http.StatusNoContent {
		t.Errorf("asking whether a session is free = %d", got.Code)
	}

	now = now.Add(12 * time.Minute)
	if got := sendFrom(http.MethodPost, "203.0.113.7"); got.Code != http.StatusNoContent {
		t.Errorf("after waiting = %d", got.Code)
	}
	if got := sendFrom(http.MethodPost, "203.0.113.7"); got.Code != http.StatusTooManyRequests {
		t.Errorf("right after that = %d", got.Code)
	}

	for i := range 30 {
		if got := sendFrom(http.MethodGet, "203.0.113.7"); got.Code != http.StatusNoContent {
			t.Fatalf("look %d = %d", i+1, got.Code)
		}
	}
	if got := sendFrom(http.MethodGet, "203.0.113.7"); got.Code != http.StatusTooManyRequests || got.Header().Get("Retry-After") != "2" {
		t.Errorf("looking too often = %d %v", got.Code, got.Header())
	}
}

func TestLimitForgetsVisitors(t *testing.T) {
	now := time.Date(2026, 12, 19, 10, 0, 0, 0, time.UTC)
	limit := newLimit(1, time.Second)
	for i := range maxVisitors {
		if wait := limit.take(strconv.Itoa(i), now); wait != 0 {
			t.Fatalf("visitor %d waits %s", i, wait)
		}
	}
	if wait := limit.take("one more", now); wait != time.Minute {
		t.Errorf("a new visitor waits %s while the memory is full", wait)
	}

	// After a minute, those who may send again are forgotten.
	if wait := limit.take("one more", now.Add(time.Minute)); wait != 0 {
		t.Errorf("a new visitor waits %s after a minute", wait)
	}
	if len(limit.free) != 1 {
		t.Errorf("%d visitors are remembered", len(limit.free))
	}
}

func TestVisitorOf(t *testing.T) {
	tests := map[string]struct {
		from, header, want string
	}{
		"someone on the same network":   {"192.168.1.20:50000", "", "192.168.1.20"},
		"pretending to be someone else": {"192.168.1.20:50000", "203.0.113.7", "192.168.1.20"},
		"through the tunnel":            {"127.0.0.1:50000", "203.0.113.7", "203.0.113.7"},
		"through the tunnel over IPv6":  {"[::1]:50000", "2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"},
		"a phone with IPv6":             {"[2001:db8:1:2:3:4:5:6]:50000", "", "2001:db8:1:2::/64"},
		"IPv4 written as IPv6":          {"[::ffff:203.0.113.7]:50000", "", "203.0.113.7"},
		"this computer itself":          {"127.0.0.1:50000", "", "127.0.0.1"},
		"a header that is no address":   {"127.0.0.1:50000", "anyone", "127.0.0.1"},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/", nil)
			request.RemoteAddr = tt.from
			if tt.header != "" {
				request.Header.Set("CF-Connecting-IP", tt.header)
			}
			if got := visitorOf(request); got != tt.want {
				t.Errorf("visitor = %q, want %q", got, tt.want)
			}
		})
	}
}
