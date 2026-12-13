package auth_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/api"
	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/platform/database/dbtest"
)

const (
	username = "dika"
	password = "kopi susu gula aren"
)

type app struct {
	t   *testing.T
	db  *pgxpool.Pool
	url string
}

// start runs the API with one account in the database.
func start(t *testing.T) app {
	t.Helper()
	db := dbtest.New(t)
	if err := auth.NewService(db).CreateOwner(t.Context(), "Dika", username, password); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(api.New(db).Adapter())
	t.Cleanup(server.Close)
	return app{t: t, db: db, url: server.URL + api.Prefix}
}

func (a app) exec(sql string) {
	a.t.Helper()
	if _, err := a.db.Exec(a.t.Context(), sql); err != nil {
		a.t.Fatal(err)
	}
}

// device is one browser with its own cookies.
type device struct {
	app
	client http.Client
}

func (a app) device() device {
	jar, err := cookiejar.New(nil)
	if err != nil {
		a.t.Fatal(err)
	}
	return device{app: a, client: http.Client{Jar: jar}}
}

type response struct {
	status int
	body   string
	header http.Header
}

func (d device) send(method, path string, body map[string]string) response {
	d.t.Helper()
	content, err := json.Marshal(body)
	if err != nil {
		d.t.Fatal(err)
	}
	if body == nil {
		content = nil
	}
	request, err := http.NewRequestWithContext(context.Background(), method, d.url+path, bytes.NewReader(content))
	if err != nil {
		d.t.Fatal(err)
	}
	answer, err := d.client.Do(request)
	if err != nil {
		d.t.Fatal(err)
	}
	defer answer.Body.Close()
	var text bytes.Buffer
	if _, err := text.ReadFrom(answer.Body); err != nil {
		d.t.Fatal(err)
	}
	return response{status: answer.StatusCode, body: text.String(), header: answer.Header}
}

func (d device) logIn(username, password string) response {
	d.t.Helper()
	return d.send(http.MethodPost, "/login", map[string]string{"username": username, "password": password})
}

func (d device) changePassword(current, next string) response {
	d.t.Helper()
	return d.send(http.MethodPut, "/me/password", map[string]string{"currentPassword": current, "newPassword": next})
}

func (d device) expectMe(status int) {
	d.t.Helper()
	if got := d.send(http.MethodGet, "/me", nil); got.status != status {
		d.t.Errorf("GET /me = %d %s, want %d", got.status, got.body, status)
	}
}

func expect(t *testing.T, got response, status int, text string) {
	t.Helper()
	if got.status != status || !strings.Contains(got.body, text) {
		t.Errorf("got %d %s, want %d with %q", got.status, got.body, status, text)
	}
}

func TestLogInAndOut(t *testing.T) {
	t.Parallel()
	phone := start(t).device()
	phone.expectMe(http.StatusUnauthorized)

	// Phones like to add a capital letter or a space.
	answer := phone.logIn(" Dika ", password)
	expect(t, answer, http.StatusOK, `"role":"Pemilik"`)
	cookie := answer.header.Get("Set-Cookie")
	for _, part := range []string{"HttpOnly", "SameSite=Strict", "Path=/api"} {
		if !strings.Contains(cookie, part) {
			t.Errorf("cookie has no %s", part)
		}
	}
	phone.expectMe(http.StatusOK)

	expect(t, phone.send(http.MethodPost, "/logout", nil), http.StatusNoContent, "")
	phone.expectMe(http.StatusUnauthorized)
}

func TestLogInRefusesWithTheSameMessage(t *testing.T) {
	t.Parallel()
	a := start(t)
	a.exec(`INSERT INTO employees (name, username, password_hash, role_id, active)
		SELECT 'Sari', 'sari', password_hash, role_id, false FROM employees WHERE username = 'dika'`)

	tests := map[string][2]string{
		"wrong password":   {username, "kopi susu gula batu"},
		"unknown username": {"nobody", password},
		"switched off":     {"sari", password},
	}
	for name, login := range tests {
		t.Run(name, func(t *testing.T) {
			expect(t, a.device().logIn(login[0], login[1]), http.StatusUnauthorized, "Username atau password salah.")
		})
	}
}

func TestLogInSlowsDownAfterWrongPasswords(t *testing.T) {
	t.Parallel()
	phone := start(t).device()
	for range 5 {
		expect(t, phone.logIn(username, "wrong"), http.StatusUnauthorized, "salah")
	}
	expect(t, phone.logIn(username, password), http.StatusTooManyRequests, "Coba lagi dalam 30 detik.")
}

func TestSessionEndsWhenSwitchedOff(t *testing.T) {
	t.Parallel()
	a := start(t)
	phone := a.device()
	phone.logIn(username, password)
	phone.expectMe(http.StatusOK)

	a.exec("UPDATE employees SET active = false")
	phone.expectMe(http.StatusUnauthorized)
}

func TestSessionIsExtendedWhileInUse(t *testing.T) {
	t.Parallel()
	a := start(t)
	phone := a.device()
	phone.logIn(username, password)

	a.exec("UPDATE sessions SET expires_at = now() + interval '1 hour'")
	phone.expectMe(http.StatusOK)
	var extended bool
	err := a.db.QueryRow(t.Context(), "SELECT expires_at > now() + interval '11 hours' FROM sessions").Scan(&extended)
	if err != nil {
		t.Fatal(err)
	}
	if !extended {
		t.Error("the session was not extended")
	}

	a.exec("UPDATE sessions SET expires_at = now() - interval '1 second'")
	phone.expectMe(http.StatusUnauthorized)
}

func TestChangePassword(t *testing.T) {
	t.Parallel()
	const next = "es kopi pandan wangi"
	a := start(t)
	phone, tablet := a.device(), a.device()
	phone.logIn(username, password)
	tablet.logIn(username, password)

	expect(t, phone.changePassword("wrong", next), http.StatusUnprocessableEntity, `"name":"currentPassword"`)
	expect(t, phone.changePassword(password, password), http.StatusUnprocessableEntity, `"name":"newPassword"`)
	expect(t, phone.changePassword(password, "short"), http.StatusUnprocessableEntity, "Minimal 10 karakter.")

	expect(t, phone.changePassword(password, next), http.StatusNoContent, "")
	phone.expectMe(http.StatusOK)
	tablet.expectMe(http.StatusUnauthorized)

	expect(t, tablet.logIn(username, password), http.StatusUnauthorized, "salah")
	expect(t, tablet.logIn(username, next), http.StatusOK, "Dika")
}

func TestResetOwnerPassword(t *testing.T) {
	t.Parallel()
	const next = "es kopi pandan wangi"
	a := start(t)
	phone := a.device()
	phone.logIn(username, password)

	if err := auth.NewService(a.db).ResetOwnerPassword(t.Context(), username, next); err != nil {
		t.Fatal(err)
	}
	phone.expectMe(http.StatusUnauthorized)
	expect(t, phone.logIn(username, next), http.StatusOK, "Dika")
}
