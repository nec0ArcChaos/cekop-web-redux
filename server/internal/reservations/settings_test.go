package reservations_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/reservations"
)

func (c cafe) save(path string, body any) {
	c.t.Helper()
	apitest.Expect(c.t, c.dika.Send(http.MethodPut, "/reservations/settings"+path, body), http.StatusNoContent, "")
}

func (c cafe) tryClose(from, to, reason string) apitest.Response {
	c.t.Helper()
	body := reservations.ClosingInput{From: from, To: to, Reason: reason}
	return c.dika.Send(http.MethodPost, "/reservations/closings", body)
}

func (c cafe) closings() []reservations.Closing {
	c.t.Helper()
	return apitest.Read[[]reservations.Closing](c.t, c.dika.Send(http.MethodGet, "/reservations/closings", nil))
}

// closedDays returns why the café is closed, by date, for today and the six days
// after that.
func (c cafe) closedDays() map[string]string {
	c.t.Helper()
	closed := map[string]string{}
	path := fmt.Sprintf("/reservations/days?from=%s&to=%s", day(0), day(6))
	for _, one := range apitest.Read[[]reservations.ReservationDay](c.t, c.sari.Send(http.MethodGet, path, nil)) {
		if one.Closed {
			closed[one.Date] = one.Reason
		}
	}
	return closed
}

func TestSchedule(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	before := cafe.add(visit(day(1)))
	cafe.save("/schedule", map[string]any{"times": []string{"19.00", "9:30", "19:00"}, "places": 2})

	want := reservations.ReservationSchedule{Times: []string{"09:30", "19:00"}, Places: 2}
	settings := apitest.Read[reservations.ReservationSettings](t, cafe.dika.Send(http.MethodGet, "/reservations/settings", nil))
	if !reflect.DeepEqual(settings.Schedule, want) {
		t.Errorf("got %+v, want %+v", settings.Schedule, want)
	}
	if got := cafe.options().Times; !slices.Equal(got, want.Times) {
		t.Errorf("staff can choose from %v", got)
	}

	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(1))), http.StatusUnprocessableEntity, `"name":"time"`)
	early := with(visit(day(1)), map[string]any{"time": "09:30"})
	cafe.add(early)
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", early), http.StatusUnprocessableEntity, "sudah penuh")

	// What was agreed before can stay.
	edit := with(visit(day(1)), map[string]any{"version": before.Version, "name": "Rina Ayu"})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(before.ID, ""), edit), http.StatusOK, `"time":"13:00","name":"Rina Ayu"`)
}

func TestScheduleMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for name, tt := range map[string]struct {
		times  []string
		places any
		want   string
	}{
		"no times":       {[]string{}, 5, `"name":"times","message":"Wajib diisi."`},
		"not a time":     {[]string{"13:00", "sore"}, 5, `"name":"times","message":"“sore” bukan jam.`},
		"after midnight": {[]string{"24:30"}, 5, `"name":"times"`},
		"no places":      {[]string{"13:00"}, 0, `"name":"places","message":"Minimal 1."`},
		"a typing error": {[]string{"13:00"}, 55, `"name":"places","message":"Maksimal 50."`},
		"half a place":   {[]string{"13:00"}, 2.5, `"name":"places","message":"Isi dengan angka bulat."`},
	} {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"times": tt.times, "places": tt.places}
			apitest.Expect(t, cafe.dika.Send(http.MethodPut, "/reservations/settings/schedule", body), http.StatusUnprocessableEntity, tt.want)
		})
	}
}

func TestMessages(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	texts := reservations.ReservationMessages{
		Visit:    "Halo {nama}, sampai {tanggal} jam {jam}.\n\n{menu} sudah siap. ",
		Delivery: "{nama} {tanggal} {jam} {menu} {total}",
		OnTheWay: "",
		Declined: "Maaf {nama}, {tanggal} jam {jam} belum bisa.",
	}
	cafe.save("/messages", texts)
	texts.Visit = strings.TrimSpace(texts.Visit)
	if got := cafe.options().Messages; got != texts {
		t.Errorf("got %+v, want %+v", got, texts)
	}

	// Customers would see anything else that is between braces.
	for field, text := range map[string]string{
		"visit":    "Halo {nma}",
		"delivery": "Halo {nama",
		"onTheWay": "Halo {na{jam}ma}",
		"declined": "Maaf, {menu} habis",
	} {
		body := map[string]any{"visit": "", "delivery": "", "onTheWay": "", "declined": ""}
		body[field] = text
		want := fmt.Sprintf(`"name":%q,"message":"Yang bisa diisi otomatis di sini hanya {nama}, {tanggal}, {jam}`, field)
		apitest.Expect(t, cafe.dika.Send(http.MethodPut, "/reservations/settings/messages", body), http.StatusUnprocessableEntity, want)
	}
}

func TestWebsiteSettings(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	settings := func() reservations.ReservationWebsite {
		t.Helper()
		answer := cafe.dika.Send(http.MethodGet, "/reservations/settings", nil)
		return apitest.Read[reservations.ReservationSettings](t, answer).Website
	}
	want := reservations.ReservationWebsite{DaysAhead: 14, Delivery: false, ReplyTime: "Kami balas di jam buka."}
	if got := settings(); got != want {
		t.Errorf("to start with: %+v, want %+v", got, want)
	}

	cafe.save("/website", map[string]any{"daysAhead": 30, "delivery": true, "replyTime": " Kami balas\nsebelum jam 10. "})
	want = reservations.ReservationWebsite{DaysAhead: 30, Delivery: true, ReplyTime: "Kami balas sebelum jam 10."}
	if got := settings(); got != want {
		t.Errorf("got %+v, want %+v", got, want)
	}

	for name, tt := range map[string]struct {
		daysAhead any
		replyTime string
		want      string
	}{
		"no days":       {0, "Kami balas di jam buka.", `"name":"daysAhead","message":"Minimal 1."`},
		"too many days": {61, "Kami balas di jam buka.", `"name":"daysAhead","message":"Maksimal 60."`},
		"no answer":     {14, " ", `"name":"replyTime","message":"Wajib diisi."`},
		"a long answer": {14, strings.Repeat("a", 101), `"name":"replyTime","message":"Maksimal 100 karakter."`},
	} {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"daysAhead": tt.daysAhead, "delivery": false, "replyTime": tt.replyTime}
			apitest.Expect(t, cafe.dika.Send(http.MethodPut, "/reservations/settings/website", body), http.StatusUnprocessableEntity, tt.want)
		})
	}

	logged := `dika reservation_settings.edited {"changes": {"delivery": {"to": true, "from": false}, "daysAhead": {"to": 30, "from": 14}, "replyTime": {"to": "Kami balas sebelum jam 10.", "from": "Kami balas di jam buka."}}}`
	if got := cafe.ChangeLog("reservation_settings", 1); !slices.Equal(got, []string{logged}) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), logged)
	}
}

func TestClosing(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting, other := cafe.add(visit(day(2))), cafe.add(visit(day(5)))
	confirmed := cafe.confirm(cafe.add(visit(day(3))))
	cafe.confirm(cafe.add(visit(day(3))))
	apitest.Expect(t, cafe.tryClose(day(2), day(4), " Libur Natal "), http.StatusNoContent, "")

	if got, want := cafe.closedDays(), map[string]string{day(2): "Libur Natal", day(3): "Libur Natal", day(4): "Libur Natal"}; !reflect.DeepEqual(got, want) {
		t.Errorf("closed on %v, want %v", got, want)
	}
	// The customers who were coming still have to hear about it.
	closing := cafe.closings()[0]
	want := reservations.Closing{ID: closing.ID, From: day(2), To: day(4), Reason: "Libur Natal", Booked: []string{day(2), day(3)}}
	if !reflect.DeepEqual(closing, want) {
		t.Errorf("got %+v, want %+v", closing, want)
	}

	// Nobody new can come, not even from another date.
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(4))), http.StatusUnprocessableEntity, "Kafe tutup")
	move := with(visit(day(2)), map[string]any{"version": other.Version})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(other.ID, ""), move), http.StatusUnprocessableEntity, "Kafe tutup")
	confirm := map[string]any{"version": waiting.Version, "bartenderId": cafe.bartender("Sari"), "menu": "Kopi susu"}
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), confirm), http.StatusConflict, "Kafe tutup")
	declined := cafe.setStatus(waiting, reservations.Declined)
	apitest.Expect(t, cafe.trySetStatus(declined, reservations.Waiting), http.StatusUnprocessableEntity, "Kafe tutup")

	// What was agreed before stays until the staff change it.
	edit := with(visit(day(3)), map[string]any{
		"version": confirmed.Version, "name": "Rani",
		"preparation": map[string]any{"bartenderId": confirmed.BartenderID, "menu": "Kopi susu"},
	})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(confirmed.ID, ""), edit), http.StatusOK, "Rani")
	if got, want := cafe.closings()[0].Booked, []string{day(3)}; !slices.Equal(got, want) {
		t.Errorf("still booked on %v, want %v", got, want)
	}

	remove := fmt.Sprintf("/reservations/closings/%d", closing.ID)
	apitest.Expect(t, cafe.dika.Send(http.MethodDelete, remove, nil), http.StatusNoContent, "")
	apitest.Expect(t, cafe.dika.Send(http.MethodDelete, remove, nil), http.StatusNotFound, "sudah dihapus")
	if got := cafe.closedDays(); len(got) > 0 || len(cafe.closings()) > 0 {
		t.Errorf("still closed on %v", got)
	}
	cafe.add(visit(day(4)))
}

func TestClosingsThatAreOver(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.Exec("INSERT INTO closings (first_day, last_day, reason) VALUES ($1::text::date, $2::text::date, 'Lewat')", day(-3), day(-1))
	cafe.Exec("INSERT INTO closings (first_day, last_day, reason) VALUES ($1::text::date, $2::text::date, '')", day(-2), day(1))
	apitest.Expect(t, cafe.tryClose(day(1), day(1), "Acara kantor"), http.StatusNoContent, "")
	apitest.Expect(t, cafe.tryClose(day(1), day(2), ""), http.StatusNoContent, "")

	var got []string
	for _, closing := range cafe.closings() {
		got = append(got, closing.From+" "+closing.To)
	}
	if want := []string{day(-2) + " " + day(1), day(1) + " " + day(1), day(1) + " " + day(2)}; !slices.Equal(got, want) {
		t.Errorf("listed %v, want %v", got, want)
	}
	// Several can be on the same day, and then one of them may know why.
	if got, want := cafe.closedDays(), map[string]string{day(0): "", day(1): "Acara kantor", day(2): ""}; !reflect.DeepEqual(got, want) {
		t.Errorf("closed on %v, want %v", got, want)
	}
}

func TestClosingMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for name, tt := range map[string]struct{ from, to, field string }{
		"yesterday":         {day(-1), day(1), "from"},
		"ends too early":    {day(3), day(2), "to"},
		"never opens again": {day(1), day(400), "to"},
	} {
		t.Run(name, func(t *testing.T) {
			want := fmt.Sprintf(`"name":%q`, tt.field)
			apitest.Expect(t, cafe.tryClose(tt.from, tt.to, ""), http.StatusUnprocessableEntity, want)
		})
	}
}

// Whoever answers requests cannot close the café or change what customers read.
func TestSettingsHaveTheirOwnPermission(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.Exec("INSERT INTO roles (name, permissions) VALUES ('Magang', '{reservations}')")
	trainee := cafe.AddEmployee("Rafi", "Magang")
	apitest.Expect(t, trainee.Send(http.MethodGet, "/reservations/options", nil), http.StatusOK, "")

	for _, route := range []struct{ method, path string }{
		{http.MethodGet, "/reservations/settings"},
		{http.MethodPut, "/reservations/settings/schedule"},
		{http.MethodPut, "/reservations/settings/messages"},
		{http.MethodPut, "/reservations/settings/website"},
		{http.MethodGet, "/reservations/closings"},
		{http.MethodPost, "/reservations/closings"},
		{http.MethodDelete, "/reservations/closings/1"},
	} {
		if got := trainee.Send(route.method, route.path, nil); got.Status != http.StatusForbidden {
			t.Errorf("%s %s = %d %s", route.method, route.path, got.Status, got.Body)
		}
	}
}

func TestSettingsChangesAreLogged(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	schedule := map[string]any{"times": []string{"10:00", "13:00"}, "places": 5}
	cafe.save("/schedule", schedule)
	cafe.save("/schedule", schedule)
	messages := cafe.options().Messages
	messages.OnTheWay = "Sedang di jalan!"
	cafe.save("/messages", messages)
	want := []string{
		`dika reservation_settings.edited {"changes": {"times": {"to": ["10:00", "13:00"], "from": ["10:00", "13:00", "16:00", "19:00"]}}}`,
		`dika reservation_settings.edited {"changes": {"onTheWayMessage": {"to": "Sedang di jalan!", "from": "Halo {nama}, pesananmu dari Cerita Kopi sedang di jalan. Selamat menikmati!"}}}`,
	}
	if got := cafe.ChangeLog("reservation_settings", 1); !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}

	apitest.Expect(t, cafe.tryClose(day(1), day(2), "Libur"), http.StatusNoContent, "")
	id := cafe.closings()[0].ID
	apitest.Expect(t, cafe.dika.Send(http.MethodDelete, fmt.Sprintf("/reservations/closings/%d", id), nil), http.StatusNoContent, "")
	details := fmt.Sprintf(`{"to": %q, "from": %q, "reason": "Libur"}`, day(2), day(1))
	want = []string{"dika closing.added " + details, "dika closing.deleted " + details}
	if got := cafe.ChangeLog("closing", id); !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}
