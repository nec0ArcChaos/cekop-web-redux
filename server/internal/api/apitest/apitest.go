// Package apitest runs the whole API with a database of its own, so that tests
// can use it the way the apps do.
package apitest

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/api"
	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/gateway"
	"ceritakopi/server/internal/platform/database/dbtest"
)

// Dika is the owner, and has the only account to start with.
const (
	Username = "dika"
	Password = "kopi susu gula aren"
)

type App struct {
	DB *pgxpool.Pool

	t   *testing.T
	url string
}

func Start(t *testing.T) App {
	t.Helper()
	db := dbtest.New(t)
	if err := auth.NewService(db).CreateOwner(t.Context(), "Dika", Username, Password); err != nil {
		t.Fatal(err)
	}
	server := httptest.NewServer(api.New(db).Adapter())
	t.Cleanup(server.Close)
	return App{DB: db, t: t, url: server.URL + api.Prefix}
}

// websiteOrigin is where the website is in tests.
const websiteOrigin = "https://website.test"

// Website returns a visitor of the website, whose browser sends requests to the
// gateway. Each call starts a gateway of its own, which does not know anyone yet.
func (a App) Website() Device {
	a.t.Helper()
	server := httptest.NewServer(gateway.Handler(a.DB, []string{websiteOrigin}))
	a.t.Cleanup(server.Close)
	return Device{t: a.t, url: server.URL}
}

// Exec changes the database without the API.
func (a App) Exec(sql string, args ...any) {
	a.t.Helper()
	if _, err := a.DB.Exec(a.t.Context(), sql, args...); err != nil {
		a.t.Fatal(err)
	}
}

// ChangeLog returns what was recorded about a subject of some kind, such as
// "role". Each entry says who did what, with the details as JSON.
func (a App) ChangeLog(kind string, id int64) []string {
	a.t.Helper()
	rows, err := a.DB.Query(a.t.Context(), `
		SELECT concat_ws(' ', e.username, c.action, c.details)
		FROM change_log c
		JOIN employees e ON e.id = c.employee_id
		WHERE c.action LIKE $1 || '.%' AND c.subject_id = $2
		ORDER BY c.id`, kind, id)
	if err != nil {
		a.t.Fatal(err)
	}
	entries, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		a.t.Fatal(err)
	}
	return entries
}

// Device is one browser with its own cookies.
type Device struct {
	client http.Client
	t      *testing.T
	url    string
	header http.Header

	unattended bool
}

func (a App) Device() Device {
	a.t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		a.t.Fatal(err)
	}
	return Device{client: http.Client{Jar: jar}, t: a.t, url: a.url}
}

// LoggedIn returns a device on which someone has logged in.
func (a App) LoggedIn(username, password string) Device {
	a.t.Helper()
	device := a.Device()
	Expect(a.t, device.LogIn(username, password), http.StatusOK, "")
	return device
}

// AddEmployee returns a device on which someone with this role has logged in.
// The username is the name in lower case, the password is the same as Dika's.
func (a App) AddEmployee(name, role string) Device {
	a.t.Helper()
	username := strings.ToLower(name)
	a.Exec(`
		INSERT INTO employees (name, username, password_hash, role_id)
		SELECT $1, $2, password_hash, (SELECT id FROM roles WHERE name = $3)
		FROM employees WHERE username = 'dika'`, name, username, role)
	return a.LoggedIn(username, Password)
}

// AtOnce sends the same request three times. Nothing can be saved in the table
// until all three are waiting for that or for each other, so they always get in
// each other's way.
func (a App) AtOnce(table string, send func() Response) []Response {
	a.t.Helper()
	return a.ManyAtOnce(3, table, func(int) Response { return send() })
}

// ManyAtOnce is like AtOnce, for any number of requests that can each be
// different.
func (a App) ManyAtOnce(count int, table string, send func(i int) Response) []Response {
	a.t.Helper()
	ctx, cancel := context.WithTimeout(a.t.Context(), 30*time.Second)
	defer cancel()
	tx, err := a.DB.Begin(ctx)
	if err != nil {
		a.t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "LOCK TABLE "+table+" IN SHARE ROW EXCLUSIVE MODE"); err != nil {
		a.t.Fatal(err)
	}

	answers := make([]Response, count)
	var sending sync.WaitGroup
	for i := range answers {
		sending.Go(func() { answers[i] = send(i) })
	}
	for waiting := 0; waiting < len(answers); {
		// A transaction would otherwise see the same activity every time.
		if _, err := tx.Exec(ctx, "SELECT pg_stat_clear_snapshot()"); err != nil {
			a.t.Fatal(err)
		}
		err := tx.QueryRow(ctx, `
			SELECT count(*) FROM pg_stat_activity
			WHERE datname = current_database() AND wait_event_type = 'Lock'`).Scan(&waiting)
		if err != nil {
			a.t.Fatal(err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		a.t.Fatal(err)
	}
	sending.Wait()
	return answers
}

// With returns the same device, which sends a header with every request.
func (d Device) With(key, value string) Device {
	d.header = d.header.Clone()
	if d.header == nil {
		d.header = http.Header{}
	}
	d.header.Set(key, value)
	return d
}

// Unattended returns the same device after everyone has walked away from it.
func (d Device) Unattended() Device {
	d.unattended = true
	return d
}

type Response struct {
	Status int
	Body   string
	Header http.Header
}

// Send makes a request. The body is sent as JSON, unless it is nil.
func (d Device) Send(method, path string, body any) Response {
	d.t.Helper()
	var content []byte
	if body != nil {
		var err error
		if content, err = json.Marshal(body); err != nil {
			d.t.Fatal(err)
		}
	}
	request, err := http.NewRequestWithContext(context.Background(), method, d.url+path, bytes.NewReader(content))
	if err != nil {
		d.t.Fatal(err)
	}
	for key, values := range d.header {
		request.Header[key] = values
	}
	if d.unattended {
		request.Header.Set("Unattended", "1")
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
	return Response{Status: answer.StatusCode, Body: text.String(), Header: answer.Header}
}

func (d Device) LogIn(username, password string) Response {
	d.t.Helper()
	return d.Send(http.MethodPost, "/login", map[string]string{"username": username, "password": password})
}

// ExpectMe checks whether someone is logged in on this device.
func (d Device) ExpectMe(status int, text string) {
	d.t.Helper()
	Expect(d.t, d.Send(http.MethodGet, "/me", nil), status, text)
}

// UserID returns the ID of who is logged in on this device.
func (d Device) UserID() int64 {
	d.t.Helper()
	return Read[auth.User](d.t, d.Send(http.MethodGet, "/me", nil)).ID
}

// Expect checks a response: its status, and some text that has to be in it.
func Expect(t *testing.T, got Response, status int, text string) {
	t.Helper()
	if got.Status != status || !strings.Contains(got.Body, text) {
		t.Errorf("got %d %s, want %d with %q", got.Status, got.Body, status, text)
	}
}

// Read returns what is in the body of a response.
func Read[T any](t *testing.T, response Response) T {
	t.Helper()
	var body T
	if err := json.Unmarshal([]byte(response.Body), &body); err != nil {
		t.Fatalf("read %q: %v", response.Body, err)
	}
	return body
}
