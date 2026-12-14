package reservations_test

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/reservations"
)

// cafe has Dika, the owner, and Sari, who works behind the bar.
type cafe struct {
	apitest.App
	t    *testing.T
	dika apitest.Device
	sari apitest.Device
}

func open(t *testing.T) cafe {
	t.Helper()
	app := apitest.Start(t)
	return cafe{
		App:  app,
		t:    t,
		dika: app.LoggedIn(apitest.Username, apitest.Password),
		sari: app.AddEmployee("Sari", "Bartender"),
	}
}

// day returns the date that is this many days away.
func day(away int) string { return wib.Date(time.Now().AddDate(0, 0, away)) }

// with returns a copy of the fields with some of them replaced.
func with(fields map[string]any, replaced map[string]any) map[string]any {
	copied := maps.Clone(fields)
	maps.Copy(copied, replaced)
	return copied
}

func visit(date string) map[string]any {
	return map[string]any{
		"date": date, "time": "13:00", "name": "Rina", "delivery": false,
		"whatsapp": "0812-3456-7890", "address": "", "story": "Lagi capek kuliah.",
	}
}

func delivery(date string) map[string]any {
	return with(visit(date), map[string]any{"name": "Bayu", "delivery": true, "address": "Jl. Kenanga 5"})
}

func path(id int64, rest string) string { return fmt.Sprintf("/reservations/%d%s", id, rest) }

func (c cafe) add(fields map[string]any) reservations.Reservation {
	c.t.Helper()
	answer := c.dika.Send(http.MethodPost, "/reservations", fields)
	if answer.Status != http.StatusCreated {
		c.t.Fatalf("add %v = %d %s", fields, answer.Status, answer.Body)
	}
	return apitest.Read[reservations.Reservation](c.t, answer)
}

func (c cafe) get(id int64) reservations.Reservation {
	c.t.Helper()
	return apitest.Read[reservations.Reservation](c.t, c.dika.Send(http.MethodGet, path(id, ""), nil))
}

func (c cafe) options() reservations.ReservationOptions {
	c.t.Helper()
	return apitest.Read[reservations.ReservationOptions](c.t, c.sari.Send(http.MethodGet, "/reservations/options", nil))
}

func (c cafe) bartender(name string) int64 {
	c.t.Helper()
	bartenders := c.options().Bartenders
	i := slices.IndexFunc(bartenders, func(one reservations.Bartender) bool { return one.Name == name })
	if i < 0 {
		c.t.Fatalf("%s cannot be chosen: %v", name, bartenders)
	}
	return bartenders[i].ID
}

// confirm chooses Sari and kopi susu.
func (c cafe) confirm(reservation reservations.Reservation) reservations.Reservation {
	c.t.Helper()
	answer := c.sari.Send(http.MethodPut, path(reservation.ID, "/confirmation"), map[string]any{
		"version": reservation.Version, "bartenderId": c.bartender("Sari"), "menu": "Kopi susu", "total": 25000,
	})
	apitest.Expect(c.t, answer, http.StatusOK, `"status":"confirmed"`)
	return apitest.Read[reservations.Reservation](c.t, answer)
}

func (c cafe) trySetStatus(reservation reservations.Reservation, status reservations.Status) apitest.Response {
	c.t.Helper()
	body := map[string]any{"version": reservation.Version, "status": status}
	return c.sari.Send(http.MethodPut, path(reservation.ID, "/status"), body)
}

func (c cafe) setStatus(reservation reservations.Reservation, status reservations.Status) reservations.Reservation {
	c.t.Helper()
	answer := c.trySetStatus(reservation, status)
	apitest.Expect(c.t, answer, http.StatusOK, fmt.Sprintf(`"status":%q`, status))
	return apitest.Read[reservations.Reservation](c.t, answer)
}

func (c cafe) list(query string) []reservations.Reservation {
	c.t.Helper()
	return apitest.Read[[]reservations.Reservation](c.t, c.sari.Send(http.MethodGet, "/reservations"+query, nil))
}

// taken returns how many places are taken, from today until a day that is this
// many days away.
func (c cafe) taken(until int) []int {
	c.t.Helper()
	days := fmt.Sprintf("/reservations/days?from=%s&to=%s", day(0), day(until))
	var taken []int
	for _, one := range apitest.Read[[]reservations.ReservationDay](c.t, c.sari.Send(http.MethodGet, days, nil)) {
		taken = append(taken, one.Taken)
	}
	return taken
}

// atOnce sends the same request three times. Nothing can be saved until all three
// are waiting for that or for each other, so they always get in each other's way.
func (c cafe) atOnce(send func() apitest.Response) []apitest.Response {
	c.t.Helper()
	ctx, cancel := context.WithTimeout(c.t.Context(), 30*time.Second)
	defer cancel()
	tx, err := c.DB.Begin(ctx)
	if err != nil {
		c.t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "LOCK TABLE reservations IN SHARE ROW EXCLUSIVE MODE"); err != nil {
		c.t.Fatal(err)
	}

	answers := make([]apitest.Response, 3)
	var sending sync.WaitGroup
	for i := range answers {
		sending.Go(func() { answers[i] = send() })
	}
	for waiting := 0; waiting < len(answers); {
		// A transaction would otherwise see the same activity every time.
		if _, err := tx.Exec(ctx, "SELECT pg_stat_clear_snapshot()"); err != nil {
			c.t.Fatal(err)
		}
		err := tx.QueryRow(ctx, `
			SELECT count(*) FROM pg_stat_activity
			WHERE datname = current_database() AND wait_event_type = 'Lock'`).Scan(&waiting)
		if err != nil {
			c.t.Fatal(err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		c.t.Fatal(err)
	}
	sending.Wait()
	return answers
}

func TestAddReservation(t *testing.T) {
	t.Parallel()
	cafe := open(t)

	later := cafe.add(with(delivery(day(1)), map[string]any{"time": "16:00", "name": " Bayu "}))
	added := cafe.add(with(visit(day(1)), map[string]any{"address": "Only a delivery has one"}))
	cafe.add(visit(day(2)))

	want := reservations.Reservation{
		ID:       added.ID,
		Version:  1,
		Status:   reservations.Waiting,
		Next:     []reservations.Status{reservations.Declined, reservations.Cancelled},
		Editable: true,
		Date:     day(1),
		Time:     "13:00",
		Name:     "Rina",
		WhatsApp: "6281234567890",
		Story:    "Lagi capek kuliah.",
		AddedBy:  "Dika",
	}
	if !reflect.DeepEqual(added, want) {
		t.Errorf("got %+v, want %+v", added, want)
	}
	if later.Name != "Bayu" || !later.Delivery || later.Address != "Jl. Kenanga 5" {
		t.Errorf("got %+v", later)
	}
	if got, want := cafe.list("?date="+day(1)), []reservations.Reservation{added, later}; !reflect.DeepEqual(got, want) {
		t.Errorf("on the day: %+v, want %+v", got, want)
	}
	if got := cafe.list("/waiting"); len(got) != 3 {
		t.Errorf("waiting: %+v", got)
	}
	if got, want := cafe.taken(3), []int{0, 2, 1, 0}; !slices.Equal(got, want) {
		t.Errorf("taken = %v, want %v", got, want)
	}
	apitest.Expect(t, cafe.dika.Send(http.MethodGet, path(999, ""), nil), http.StatusNotFound, "tidak ditemukan")
}

func TestDays(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	answer := cafe.dika.Send(http.MethodGet, "/reservations/days?from=2026-12-31&to=2027-01-01", nil)
	apitest.Expect(t, answer, http.StatusOK, `[{"date":"2026-12-31","taken":0,"places":5,"closed":false,"reason":""},{"date":"2027-01-01",`)

	for _, wrong := range []string{"from=2026-12-31&to=2026-12-30", "from=2026-01-01&to=2036-01-01", "from=2026-02-30&to=2026-03-01", "from=2026-12-31"} {
		apitest.Expect(t, cafe.dika.Send(http.MethodGet, "/reservations/days?"+wrong, nil), http.StatusUnprocessableEntity, "")
	}
}

func TestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))

	tests := map[string]struct {
		replaced map[string]any
		field    string
	}{
		"no name":             {map[string]any{"name": "  "}, "name"},
		"yesterday":           {map[string]any{"date": day(-1)}, "date"},
		"a wrong year":        {map[string]any{"date": "2206-12-19"}, "date"},
		"no time":             {map[string]any{"time": ""}, "time"},
		"closed at that time": {map[string]any{"time": "09:30"}, "time"},
		"half a number":       {map[string]any{"whatsapp": "0812"}, "whatsapp"},
		"delivery to nowhere": {map[string]any{"delivery": true, "address": " "}, "address"},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			input := with(visit(day(1)), tt.replaced)
			want := fmt.Sprintf(`"name":%q`, tt.field)
			apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", input), http.StatusUnprocessableEntity, want)
			edit := with(input, map[string]any{"version": waiting.Version})
			apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(waiting.ID, ""), edit), http.StatusUnprocessableEntity, want)
		})
	}
}

func TestDayHasFivePlaces(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	first := cafe.add(visit(day(1)))
	for range 4 {
		cafe.add(visit(day(1))) // at the same time, which is fine
	}
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1))), http.StatusUnprocessableEntity, "sudah penuh")
	tomorrow := cafe.add(visit(day(2)))
	move := with(visit(day(1)), map[string]any{"version": tomorrow.Version})
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(tomorrow.ID, ""), move), http.StatusUnprocessableEntity, "sudah penuh")

	// Declining makes room, until someone else takes it.
	declined := cafe.setStatus(first, reservations.Declined)
	cafe.add(visit(day(1)))
	apitest.Expect(t, cafe.trySetStatus(declined, reservations.Waiting), http.StatusUnprocessableEntity, "sudah penuh")
	if got, want := cafe.taken(2), []int{0, 5, 1}; !slices.Equal(got, want) {
		t.Errorf("taken = %v, want %v", got, want)
	}

	// A visit that is over still counts.
	last := cafe.list("?date=" + day(1))[5]
	cafe.setStatus(cafe.confirm(last), reservations.Done)
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1))), http.StatusUnprocessableEntity, "sudah penuh")
}

func TestLastPlaceGoesToOnePerson(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for range 4 {
		cafe.add(visit(day(1)))
	}

	added := 0
	for _, answer := range cafe.atOnce(func() apitest.Response {
		return cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1)))
	}) {
		if answer.Status == http.StatusCreated {
			added++
		} else {
			apitest.Expect(t, answer, http.StatusUnprocessableEntity, "sudah penuh")
		}
	}
	if got := cafe.taken(1)[1]; added != 1 || got != 5 {
		t.Errorf("%d got the last place, %d places are taken", added, got)
	}
}

func TestConfirm(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.AddEmployee("Budi", "Kasir")
	sari, budi := cafe.bartender("Sari"), cafe.bartender("Budi")
	cafe.Exec("UPDATE employees SET active = false WHERE username = 'budi'")
	waiting := cafe.add(visit(day(1)))

	for name, tt := range map[string]struct {
		bartender int64
		menu      string
		field     string
	}{
		"no bartender":         {0, "Kopi susu", "bartenderId"},
		"unknown bartender":    {999, "Kopi susu", "bartenderId"},
		"a bartender who left": {budi, "Kopi susu", "bartenderId"},
		"no menu":              {sari, "  ", "menu"},
	} {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"version": waiting.Version, "bartenderId": tt.bartender, "menu": tt.menu}
			answer := cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), body)
			apitest.Expect(t, answer, http.StatusUnprocessableEntity, fmt.Sprintf(`"name":%q`, tt.field))
		})
	}
	apitest.Expect(t, cafe.trySetStatus(waiting, reservations.Confirmed), http.StatusConflict, "tidak bisa diubah")

	confirmed := cafe.confirm(waiting)
	if confirmed.BartenderID != sari || confirmed.Bartender != "Sari" || confirmed.Menu != "Kopi susu" || confirmed.Total != 0 {
		t.Errorf("a visit is confirmed as %+v", confirmed)
	}
	if got := cafe.confirm(cafe.add(delivery(day(1)))); got.Total != 25000 {
		t.Errorf("a delivery costs %d", got.Total)
	}
	again := map[string]any{"version": confirmed.Version, "bartenderId": sari, "menu": "Teh"}
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), again), http.StatusConflict, "tidak bisa diubah")
}

func TestStatusFollowsTheVisit(t *testing.T) {
	t.Parallel()
	cafe := open(t)

	came := cafe.setStatus(cafe.confirm(cafe.add(visit(day(0)))), reservations.Done)
	apitest.Expect(t, cafe.trySetStatus(came, reservations.Cancelled), http.StatusConflict, "tidak bisa diubah")
	missed := cafe.setStatus(cafe.setStatus(came, reservations.Confirmed), reservations.NoShow)
	apitest.Expect(t, cafe.trySetStatus(missed, reservations.OnTheWay), http.StatusConflict, "tidak bisa diubah")

	packed := cafe.confirm(cafe.add(delivery(day(0))))
	apitest.Expect(t, cafe.trySetStatus(packed, reservations.NoShow), http.StatusConflict, "tidak bisa diubah")
	left := cafe.setStatus(packed, reservations.OnTheWay)
	if arrived := cafe.setStatus(left, reservations.Done); !left.Editable || arrived.Editable {
		t.Errorf("can be edited on the way: %v, and after that: %v", left.Editable, arrived.Editable)
	}

	// A wrong button can be undone, and the choices that were made are still there.
	cancelled := cafe.setStatus(cafe.confirm(cafe.add(visit(day(0)))), reservations.Cancelled)
	if back := cafe.setStatus(cancelled, reservations.Waiting); back.Menu != "Kopi susu" || back.Bartender != "Sari" {
		t.Errorf("got %+v", back)
	}
}

func TestSecondPersonHasToLookAgain(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	confirmed := cafe.confirm(waiting)

	// Dika still has the page from before that.
	for _, late := range []struct {
		path string
		body map[string]any
	}{
		{"", visit(day(2))},
		{"/confirmation", map[string]any{"bartenderId": cafe.bartender("Dika"), "menu": "Teh"}},
		{"/status", map[string]any{"status": reservations.Declined}},
	} {
		body := with(late.body, map[string]any{"version": waiting.Version})
		apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(waiting.ID, late.path), body), http.StatusConflict, "diubah orang lain")
	}
	if got := cafe.get(waiting.ID); !reflect.DeepEqual(got, confirmed) {
		t.Errorf("got %+v, want %+v", got, confirmed)
	}
}

func TestOnlyOnePersonConfirms(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	body := map[string]any{"version": waiting.Version, "bartenderId": cafe.bartender("Sari"), "menu": "Kopi susu"}

	confirmed := 0
	for _, answer := range cafe.atOnce(func() apitest.Response {
		return cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), body)
	}) {
		if answer.Status == http.StatusOK {
			confirmed++
		} else {
			apitest.Expect(t, answer, http.StatusConflict, "diubah orang lain")
		}
	}
	if confirmed != 1 {
		t.Errorf("%d people confirmed it", confirmed)
	}
}

func TestEditReservation(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	edit := func(reservation reservations.Reservation, input map[string]any) apitest.Response {
		return cafe.sari.Send(http.MethodPut, path(reservation.ID, ""), with(input, map[string]any{"version": reservation.Version}))
	}

	moved := apitest.Read[reservations.Reservation](t, edit(waiting, with(delivery(day(2)), map[string]any{"time": "19:00"})))
	if moved.Date != day(2) || moved.Time != "19:00" || moved.Name != "Bayu" || !moved.Delivery || moved.Menu != "" {
		t.Errorf("got %+v", moved)
	}
	apitest.Expect(t, edit(waiting, visit(day(1))), http.StatusConflict, "diubah orang lain")
	if got, want := cafe.taken(2), []int{0, 0, 1}; !slices.Equal(got, want) {
		t.Errorf("taken = %v, want %v", got, want)
	}

	// Once it is confirmed, there is a bartender and a menu to keep.
	confirmed := cafe.confirm(moved)
	apitest.Expect(t, edit(confirmed, delivery(day(2))), http.StatusUnprocessableEntity, `"name":"bartenderId"`)
	cafe.Exec("UPDATE employees SET active = false WHERE username = 'sari'")
	prepared := map[string]any{"bartenderId": confirmed.BartenderID, "menu": "Teh tarik", "total": 30000}
	edited := cafe.dika.Send(http.MethodPut, path(confirmed.ID, ""),
		with(delivery(day(2)), map[string]any{"version": confirmed.Version, "preparation": prepared}))
	apitest.Expect(t, edited, http.StatusOK, `"bartender":"Sari","menu":"Teh tarik","total":30000`)
}

func TestClosedReservationStaysAsItIs(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	done := cafe.setStatus(cafe.confirm(cafe.add(visit(day(0)))), reservations.Done)
	edit := with(visit(day(1)), map[string]any{"version": done.Version})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(done.ID, ""), edit), http.StatusConflict, "sudah ditutup")
}

// An old one can still be open, because nobody said what came of it.
func TestEditKeepsADateThatHasPassed(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(0)))
	cafe.Exec("UPDATE reservations SET starts_at = starts_at - interval '3 days 2 hours'")

	edit := with(visit(day(-3)), map[string]any{"version": waiting.Version, "time": "11:00", "name": "Rina Ayu"})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, ""), edit), http.StatusOK, `"time":"11:00","name":"Rina Ayu"`)
}

func TestNews(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	news := func(device apitest.Device) reservations.ReservationNews {
		t.Helper()
		return apitest.Read[reservations.ReservationNews](t, device.Send(http.MethodGet, "/reservations/news", nil))
	}
	if got := news(cafe.sari); got != (reservations.ReservationNews{}) {
		t.Errorf("nothing happened yet, but got %+v", got)
	}

	first, second := cafe.add(visit(day(1))), cafe.add(visit(day(2)))
	before := news(cafe.sari)
	if before.Waiting != 2 || before.Newest != second.ID {
		t.Errorf("Sari gets %+v", before)
	}
	if got := news(cafe.dika); got.Waiting != 2 || got.Newest != 0 {
		t.Errorf("Dika wrote both down, but gets %+v", got)
	}

	cafe.confirm(second)
	confirmed := news(cafe.sari)
	if confirmed.Waiting != 1 || confirmed.Newest != first.ID || confirmed.Version <= before.Version {
		t.Errorf("after confirming: %+v, before: %+v", confirmed, before)
	}
	cafe.setStatus(first, reservations.Declined)
	declined := news(cafe.sari)
	if declined.Waiting != 0 || declined.Newest != 0 || declined.Version <= confirmed.Version {
		t.Errorf("after declining: %+v, before: %+v", declined, confirmed)
	}
}

func TestOldStoriesAreErased(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	service := reservations.NewService(cafe.DB)
	old := cafe.confirm(cafe.add(with(delivery(day(0)), map[string]any{"time": "19:00"})))
	recent := cafe.add(with(visit(day(0)), map[string]any{"time": "10:00"}))
	cafe.Exec("UPDATE reservations SET starts_at = starts_at - interval '31 days' WHERE id = $1", old.ID)
	cafe.Exec("UPDATE reservations SET starts_at = starts_at - interval '30 days' WHERE id = $1", recent.ID)
	if err := service.Erase(t.Context()); err != nil {
		t.Fatal(err)
	}

	got := cafe.get(old.ID)
	if got.WhatsApp != "" || got.Address != "" || got.Story != "" || !got.Erased {
		t.Errorf("after 31 days there is still %+v", got)
	}
	if got.Name != "Bayu" || got.Menu != "Kopi susu" || got.Total != 25000 {
		t.Errorf("too much is gone: %+v", got)
	}
	if got := cafe.get(recent.ID); got.WhatsApp == "" || got.Story == "" || got.Erased {
		t.Errorf("after 30 days there is only %+v", got)
	}
}

func TestChangesAreLoggedWithoutSecrets(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	edited := apitest.Read[reservations.Reservation](t, cafe.sari.Send(http.MethodPut, path(waiting.ID, ""), with(delivery(day(1)), map[string]any{
		"version": waiting.Version, "time": "16:00", "whatsapp": "0813 1111 2222", "story": "Baru lulus.",
	})))
	same := cafe.sari.Send(http.MethodPut, path(waiting.ID, ""), with(delivery(day(1)), map[string]any{
		"version": edited.Version, "time": "16:00", "whatsapp": "0813 1111 2222", "story": "Baru lulus.",
	}))
	apitest.Expect(t, same, http.StatusOK, "Bayu")
	cafe.setStatus(cafe.confirm(apitest.Read[reservations.Reservation](t, same)), reservations.OnTheWay)

	got := cafe.ChangeLog("reservation", waiting.ID)
	want := []string{
		fmt.Sprintf(`dika reservation.added {"date": %q, "name": "Rina", "time": "13:00", "delivery": false}`, day(1)),
		`sari reservation.edited {"name": "Bayu", "changes": {"name": {"to": "Bayu", "from": "Rina"}, "time": {"to": "16:00", "from": "13:00"}, "story": {"to": null, "from": null}, "address": {"to": null, "from": null}, "delivery": {"to": true, "from": false}, "whatsapp": {"to": null, "from": null}}}`,
		`sari reservation.status_changed {"to": "confirmed", "from": "waiting", "name": "Bayu"}`,
		`sari reservation.status_changed {"to": "on_the_way", "from": "confirmed", "name": "Bayu"}`,
	}
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestStartingRolesGetAccess(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for role, want := range map[string]struct{ reservations, settings int }{
		"Admin":     {http.StatusOK, http.StatusOK},
		"Bartender": {http.StatusOK, http.StatusForbidden},
		"Kasir":     {http.StatusForbidden, http.StatusForbidden},
	} {
		device := cafe.AddEmployee(role, role)
		apitest.Expect(t, device.Send(http.MethodGet, "/reservations/waiting", nil), want.reservations, "")
		apitest.Expect(t, device.Send(http.MethodGet, "/reservations/settings", nil), want.settings, "")
	}
}
