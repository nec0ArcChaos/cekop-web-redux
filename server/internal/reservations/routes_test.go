package reservations_test

import (
	"fmt"
	"maps"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/reservations"
)

// cafe has Dika, the owner, and Sari, who works behind the bar. Both of them
// visit customers. The menu has kopi susu for 25.000, and teh tarik for 15.000
// hot and 17.000 cold.
type cafe struct {
	apitest.App
	t    *testing.T
	dika apitest.Device
	sari apitest.Device
}

// open starts a café with four sessions every day, at 10:00, 13:00, 16:00 and
// 19:00, so that a test can use any date.
func open(t *testing.T) cafe {
	t.Helper()
	cafe := openAsItStarts(t)
	cafe.Exec("UPDATE reservation_settings SET weekdays = '{0,1,2,3,4,5,6}', times = '{10:00,13:00,16:00,19:00}'")
	return cafe
}

// openAsItStarts starts a café with the settings that it starts with: two
// sessions on Friday and two on Saturday.
func openAsItStarts(t *testing.T) cafe {
	t.Helper()
	app := apitest.Start(t)
	// Roles that the café added itself.
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Bartender', '{reservations}'), ('Kasir', '{sales}')")
	app.Exec("INSERT INTO bartenders (name) VALUES ('Sari'), ('Dika')")
	cafe := cafe{
		App:  app,
		t:    t,
		dika: app.LoggedIn(apitest.Username, apitest.Password),
		sari: app.AddEmployee("Sari", "Bartender"),
	}
	coffee := apitest.Read[[]products.Category](t, cafe.dika.Send(http.MethodGet, "/menu", nil))[0].ID
	for _, product := range []products.ProductInput{
		{Name: "Kopi susu", CategoryID: coffee, Variants: []products.VariantInput{{Price: 25000}}},
		{Name: "Teh tarik", CategoryID: coffee, Variants: []products.VariantInput{{Name: "Panas", Price: 15000}, {Name: "Dingin", Price: 17000}}},
	} {
		apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/products", product), http.StatusNoContent, "")
	}
	return cafe
}

// code finds something on the menu by what people call it, such as "Teh tarik,
// Panas".
func (c cafe) code(name string) string {
	c.t.Helper()
	for _, category := range apitest.Read[[]products.Category](c.t, c.dika.Send(http.MethodGet, "/menu", nil)) {
		for _, product := range category.Products {
			for _, variant := range product.Variants {
				if strings.TrimSuffix(product.Name+", "+variant.Name, ", ") == name {
					return variant.Code
				}
			}
		}
	}
	c.t.Fatalf("%s is not on the menu", name)
	return ""
}

// items returns the codes of what people call them.
func (c cafe) items(names ...string) []string {
	c.t.Helper()
	codes := make([]string, len(names))
	for i, name := range names {
		codes[i] = c.code(name)
	}
	return codes
}

// day returns the date that is this many days away.
func day(away int) string { return wib.Date(time.Now().AddDate(0, 0, away)) }

// with returns a copy of the fields with some of them replaced.
func with(fields map[string]any, replaced map[string]any) map[string]any {
	copied := maps.Clone(fields)
	maps.Copy(copied, replaced)
	return copied
}

// visit is a reservation for the session at 13:00.
func visit(date string) map[string]any {
	return map[string]any{
		"date": date, "time": "13:00", "name": "Rina", "whatsapp": "0812-3456-7890",
		"address": "Jl. Kenanga 5", "story": "Lagi capek kuliah.",
	}
}

// visitAt is a reservation for another session.
func visitAt(date, clock string) map[string]any {
	return with(visit(date), map[string]any{"time": clock})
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
		"version": reservation.Version, "bartenderId": c.bartender("Sari"), "items": c.items("Kopi susu"),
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

// taken returns how many sessions are taken on each day, from today until a day
// that is this many days away.
func (c cafe) taken(until int) []int {
	c.t.Helper()
	days := fmt.Sprintf("/reservations/days?from=%s&to=%s", day(0), day(until))
	var taken []int
	for _, one := range apitest.Read[[]reservations.ReservationDay](c.t, c.sari.Send(http.MethodGet, days, nil)) {
		taken = append(taken, one.Taken)
	}
	return taken
}

func TestAddReservation(t *testing.T) {
	t.Parallel()
	cafe := open(t)

	later := cafe.add(with(visitAt(day(1), "16:00"), map[string]any{"name": " Bayu ", "address": " Jl. Melati 2\r\nBandung "}))
	added := cafe.add(visit(day(1)))
	cafe.add(visit(day(2)))

	want := reservations.Reservation{
		ID:       added.ID,
		Version:  1,
		Status:   reservations.Waiting,
		Next:     []reservations.Status{reservations.Declined, reservations.Cancelled},
		Editable: true,
		Date:     day(1),
		Time:     "13:00",
		End:      "16:00",
		Name:     "Rina",
		WhatsApp: "6281234567890",
		Address:  "Jl. Kenanga 5",
		Story:    "Lagi capek kuliah.",
		Items:    []reservations.ReservationItem{},
		AddedBy:  "Dika",
	}
	if !reflect.DeepEqual(added, want) {
		t.Errorf("got %+v, want %+v", added, want)
	}
	if later.Name != "Bayu" || later.Address != "Jl. Melati 2\nBandung" || later.End != "19:00" {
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
	cafe := openAsItStarts(t)
	// A Thursday has no sessions, and a Friday has the two that the café starts with.
	answer := cafe.dika.Send(http.MethodGet, "/reservations/days?from=2026-12-31&to=2027-01-01", nil)
	apitest.Expect(t, answer, http.StatusOK, `[{"date":"2026-12-31","sessions":[],"taken":0,"closed":false,"reason":""},`+
		`{"date":"2027-01-01","sessions":[{"time":"19:00","end":"22:00","taken":false},{"time":"23:00","end":"02:00","taken":false}],"taken":0,"closed":false,"reason":""}]`)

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
		"no name":       {map[string]any{"name": "  "}, "name"},
		"yesterday":     {map[string]any{"date": day(-1)}, "date"},
		"a wrong year":  {map[string]any{"date": "2206-12-19"}, "date"},
		"no time":       {map[string]any{"time": ""}, "time"},
		"not a session": {map[string]any{"time": "11:30"}, "time"},
		"half a number": {map[string]any{"whatsapp": "0812"}, "whatsapp"},
		"no address":    {map[string]any{"address": " \n "}, "address"},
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

func TestOneReservationPerSession(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	first := cafe.add(visit(day(1)))
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1))), http.StatusUnprocessableEntity,
		`"name":"time","message":"Sesi ini sudah terisi. Pilih sesi lain, ya."`)
	other := cafe.add(visitAt(day(1), "16:00"))
	move := with(visit(day(1)), map[string]any{"version": other.Version})
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(other.ID, ""), move), http.StatusUnprocessableEntity, "sudah terisi")

	// Declining frees the session, until someone else takes it.
	declined := cafe.setStatus(first, reservations.Declined)
	again := cafe.add(visit(day(1)))
	apitest.Expect(t, cafe.trySetStatus(declined, reservations.Waiting), http.StatusUnprocessableEntity, "sudah terisi")
	if got, want := cafe.taken(2), []int{0, 2, 0}; !slices.Equal(got, want) {
		t.Errorf("taken = %v, want %v", got, want)
	}

	// A visit that is over keeps its session.
	cafe.setStatus(cafe.confirm(again), reservations.Done)
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1))), http.StatusUnprocessableEntity, "sudah terisi")

	days := fmt.Sprintf("/reservations/days?from=%s&to=%s", day(1), day(1))
	got := apitest.Read[[]reservations.ReservationDay](t, cafe.sari.Send(http.MethodGet, days, nil))[0].Sessions
	want := []reservations.ReservationSession{
		{Time: "10:00", End: "13:00"},
		{Time: "13:00", End: "16:00", Taken: true},
		{Time: "16:00", End: "19:00", Taken: true},
		{Time: "19:00", End: "22:00"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("sessions = %+v, want %+v", got, want)
	}
}

func TestSessionGoesToOnePerson(t *testing.T) {
	t.Parallel()
	cafe := open(t)

	added := 0
	for _, answer := range cafe.AtOnce("reservations", func() apitest.Response {
		return cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1)))
	}) {
		if answer.Status == http.StatusCreated {
			added++
		} else {
			apitest.Expect(t, answer, http.StatusUnprocessableEntity, "sudah terisi")
		}
	}
	if got := cafe.taken(1)[1]; added != 1 || got != 1 {
		t.Errorf("%d got the session, and %d reservations take it", added, got)
	}
}

func TestConfirm(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.Exec("INSERT INTO bartenders (name, active) VALUES ('Budi', false)")
	sari := cafe.bartender("Sari")
	var budi int64
	cafe.DB.QueryRow(t.Context(), "SELECT id FROM bartenders WHERE name = 'Budi'").Scan(&budi)
	kopi, dingin := cafe.code("Kopi susu"), cafe.code("Teh tarik, Dingin")
	cafe.Exec("UPDATE product_variants SET active = false WHERE code = $1", dingin)
	waiting := cafe.add(visit(day(1)))

	for name, tt := range map[string]struct {
		bartender int64
		items     []string
		problem   string
	}{
		"no bartender":         {0, []string{kopi}, `"name":"bartenderId"`},
		"unknown bartender":    {999, []string{kopi}, `"name":"bartenderId"`},
		"a bartender who left": {budi, []string{kopi}, `"name":"bartenderId"`},
		"no menu":              {sari, []string{" "}, "Pilih menunya."},
		"not on the menu":      {sari, []string{kopi, "M-9999"}, "M-9999 sudah tidak ada di menu."},
		"no longer on it":      {sari, []string{dingin}, dingin + " sudah tidak ada di menu."},
	} {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"version": waiting.Version, "bartenderId": tt.bartender, "items": tt.items}
			answer := cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), body)
			apitest.Expect(t, answer, http.StatusUnprocessableEntity, tt.problem)
		})
	}
	apitest.Expect(t, cafe.trySetStatus(waiting, reservations.Confirmed), http.StatusConflict, "tidak bisa diubah")

	// Something chosen twice counts once.
	body := map[string]any{"version": waiting.Version, "bartenderId": sari, "items": []string{" " + strings.ToLower(kopi), cafe.code("Teh tarik, Panas"), kopi}}
	confirmed := apitest.Read[reservations.Reservation](t, cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), body))
	want := []reservations.ReservationItem{{Code: kopi, Name: "Kopi susu", Price: 25000}, {Code: cafe.code("Teh tarik, Panas"), Name: "Teh tarik, Panas", Price: 15000}}
	if confirmed.BartenderID != sari || confirmed.Bartender != "Sari" || !slices.Equal(confirmed.Items, want) || confirmed.Menu != "Kopi susu + Teh tarik, Panas" {
		t.Errorf("confirmed as %+v", confirmed)
	}
	if confirmed.MenuPrice != 40000 || confirmed.Fee != 50000 || confirmed.Price != 90000 || confirmed.PriceSetBy != "" || !confirmed.Payable {
		t.Errorf("the price is %+v", confirmed)
	}
	again := map[string]any{"version": confirmed.Version, "bartenderId": sari, "items": []string{kopi}}
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), again), http.StatusConflict, "tidak bisa diubah")
}

func TestStatusFollowsTheVisit(t *testing.T) {
	t.Parallel()
	cafe := open(t)

	came := cafe.setStatus(cafe.confirm(cafe.add(visit(day(0)))), reservations.Done)
	apitest.Expect(t, cafe.trySetStatus(came, reservations.Cancelled), http.StatusConflict, "tidak bisa diubah")
	missed := cafe.setStatus(cafe.setStatus(came, reservations.Confirmed), reservations.NoShow)
	apitest.Expect(t, cafe.trySetStatus(missed, reservations.OnTheWay), http.StatusConflict, "tidak bisa diubah")

	// The bartender always goes to the customer, who may not be there.
	left := cafe.setStatus(cafe.confirm(cafe.add(visitAt(day(0), "16:00"))), reservations.OnTheWay)
	if arrived := cafe.setStatus(left, reservations.Done); !left.Editable || arrived.Editable {
		t.Errorf("can be edited on the way: %v, and after that: %v", left.Editable, arrived.Editable)
	}
	cafe.setStatus(cafe.setStatus(cafe.confirm(cafe.add(visitAt(day(0), "19:00"))), reservations.OnTheWay), reservations.NoShow)

	// A wrong button can be undone, and the choices that were made are still there.
	cancelled := cafe.setStatus(cafe.confirm(cafe.add(visitAt(day(0), "10:00"))), reservations.Cancelled)
	if back := cafe.setStatus(cancelled, reservations.Waiting); back.Menu != "Kopi susu" || back.Bartender != "Sari" || back.Payable {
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
		{"/confirmation", map[string]any{"bartenderId": cafe.bartender("Dika"), "items": cafe.items("Teh tarik, Panas")}},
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
	body := map[string]any{"version": waiting.Version, "bartenderId": cafe.bartender("Sari"), "items": cafe.items("Kopi susu")}

	confirmed := 0
	for _, answer := range cafe.AtOnce("reservations", func() apitest.Response {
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
	bayu := with(visitAt(day(2), "19:00"), map[string]any{"name": "Bayu", "address": "Jl. Melati 2"})

	moved := apitest.Read[reservations.Reservation](t, edit(waiting, bayu))
	if moved.Date != day(2) || moved.Time != "19:00" || moved.End != "22:00" || moved.Name != "Bayu" || moved.Address != "Jl. Melati 2" || moved.Menu != "" {
		t.Errorf("got %+v", moved)
	}
	apitest.Expect(t, edit(waiting, visit(day(1))), http.StatusConflict, "diubah orang lain")
	if got, want := cafe.taken(2), []int{0, 0, 1}; !slices.Equal(got, want) {
		t.Errorf("taken = %v, want %v", got, want)
	}
	cafe.add(visit(day(1))) // the session that it had is free again

	// Once it is confirmed, there is a bartender and a menu to keep.
	confirmed := cafe.confirm(moved)
	apitest.Expect(t, edit(confirmed, bayu), http.StatusUnprocessableEntity, `"name":"bartenderId"`)
	cafe.Exec("UPDATE bartenders SET active = false WHERE name = 'Sari'")
	prepared := map[string]any{"bartenderId": confirmed.BartenderID, "items": cafe.items("Teh tarik, Dingin")}
	edited := cafe.dika.Send(http.MethodPut, path(confirmed.ID, ""), with(bayu, map[string]any{"version": confirmed.Version, "preparation": prepared}))
	apitest.Expect(t, edited, http.StatusOK, fmt.Sprintf(
		`"bartender":"Sari","items":[{"code":%q,"name":"Teh tarik, Dingin","price":17000}],"menu":"Teh tarik, Dingin","menuPrice":17000,"fee":50000,"price":67000`,
		cafe.code("Teh tarik, Dingin"),
	))
}

func TestClosedReservationStaysAsItIs(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	done := cafe.setStatus(cafe.confirm(cafe.add(visit(day(0)))), reservations.Done)
	edit := with(visit(day(1)), map[string]any{"version": done.Version})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(done.ID, ""), edit), http.StatusConflict, "sudah ditutup")
}

// An old one can still be open, because nobody said what came of it. Its time
// is no longer a session either.
func TestEditKeepsADateThatHasPassed(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(0)))
	cafe.Exec("UPDATE reservations SET starts_at = starts_at - interval '3 days 2 hours', ends_at = ends_at - interval '3 days 2 hours'")

	edit := with(visitAt(day(-3), "11:00"), map[string]any{"version": waiting.Version, "name": "Rina Ayu"})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, ""), edit), http.StatusOK, `"time":"11:00","end":"14:00","name":"Rina Ayu"`)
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
	old := cafe.confirm(cafe.add(with(visitAt(day(0), "19:00"), map[string]any{"name": "Bayu"})))
	recent := cafe.add(visitAt(day(0), "10:00"))
	cafe.Exec("UPDATE reservations SET starts_at = starts_at - interval '31 days', ends_at = ends_at - interval '31 days' WHERE id = $1", old.ID)
	cafe.Exec("UPDATE reservations SET starts_at = starts_at - interval '30 days', ends_at = ends_at - interval '30 days' WHERE id = $1", recent.ID)
	if err := service.Erase(t.Context()); err != nil {
		t.Fatal(err)
	}

	got := cafe.get(old.ID)
	if got.WhatsApp != "" || got.Address != "" || got.Story != "" || !got.Erased {
		t.Errorf("after 31 days there is still %+v", got)
	}
	if got.Name != "Bayu" || got.Menu != "Kopi susu" || got.Price != 75000 {
		t.Errorf("too much is gone: %+v", got)
	}
	if got := cafe.get(recent.ID); got.WhatsApp == "" || got.Address == "" || got.Story == "" || got.Erased {
		t.Errorf("after 30 days there is only %+v", got)
	}
}

func TestChangesAreLoggedWithoutSecrets(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	changed := map[string]any{"name": "Bayu", "whatsapp": "0813 1111 2222", "address": "Jl. Melati 2", "story": "Baru lulus."}
	edited := apitest.Read[reservations.Reservation](t, cafe.sari.Send(http.MethodPut, path(waiting.ID, ""),
		with(with(visitAt(day(1), "16:00"), changed), map[string]any{"version": waiting.Version})))
	same := cafe.sari.Send(http.MethodPut, path(waiting.ID, ""),
		with(with(visitAt(day(1), "16:00"), changed), map[string]any{"version": edited.Version}))
	apitest.Expect(t, same, http.StatusOK, "Bayu")
	cafe.setStatus(cafe.confirm(apitest.Read[reservations.Reservation](t, same)), reservations.OnTheWay)

	got := cafe.ChangeLog("reservation", waiting.ID)
	want := []string{
		fmt.Sprintf(`dika reservation.added {"date": %q, "name": "Rina", "time": "13:00"}`, day(1)),
		`sari reservation.edited {"name": "Bayu", "changes": {"name": {"to": "Bayu", "from": "Rina"}, "time": {"to": "16:00", "from": "13:00"}, "story": {"to": null, "from": null}, "address": {"to": null, "from": null}, "whatsapp": {"to": null, "from": null}}}`,
		`sari reservation.status_changed {"to": "confirmed", "from": "waiting", "name": "Bayu"}`,
		`sari reservation.status_changed {"to": "on_the_way", "from": "confirmed", "name": "Bayu"}`,
	}
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestAdminsGetAccess(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	admin := cafe.AddEmployee("Rina", "Admin")
	apitest.Expect(t, admin.Send(http.MethodGet, "/reservations/waiting", nil), http.StatusOK, "")
	apitest.Expect(t, admin.Send(http.MethodGet, "/reservations/settings", nil), http.StatusOK, "")
}
