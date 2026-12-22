package reservations_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/platform/wib"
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

// next returns the first date after today that is on the weekday.
func next(weekday time.Weekday) string {
	for away := 1; ; away++ {
		if midnight, _ := wib.At(day(away), "00:00"); midnight.Weekday() == weekday {
			return day(away)
		}
	}
}

func TestSchedule(t *testing.T) {
	t.Parallel()
	cafe := openAsItStarts(t)
	schedule := func() reservations.ReservationSchedule {
		t.Helper()
		answer := cafe.dika.Send(http.MethodGet, "/reservations/settings", nil)
		return apitest.Read[reservations.ReservationSettings](t, answer).Schedule
	}
	want := reservations.ReservationSchedule{Weekdays: []int32{5, 6}, Times: []string{"19:00", "23:00"}, Hours: 3, Notice: 24, DaysAhead: 14}
	if got := schedule(); !reflect.DeepEqual(got, want) {
		t.Errorf("to start with: %+v, want %+v", got, want)
	}
	before := cafe.add(visitAt(next(time.Friday), "19:00"))

	cafe.save("/schedule", map[string]any{"weekdays": []int{6, 0, 6}, "times": []string{"21.00", "9:30", "21:00"}, "hours": 2, "notice": 0, "daysAhead": 7})
	want = reservations.ReservationSchedule{Weekdays: []int32{0, 6}, Times: []string{"09:30", "21:00"}, Hours: 2, Notice: 0, DaysAhead: 7}
	if got := schedule(); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
	if got := cafe.options().Notice; got != 0 {
		t.Errorf("the forms suggest a session %d hours ahead", got)
	}
	if got := cafe.add(visitAt(next(time.Sunday), "09:30")); got.End != "11:30" {
		t.Errorf("a session of two hours ends at %s", got.End)
	}
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visitAt(next(time.Monday), "09:30")),
		http.StatusUnprocessableEntity, `"name":"date","message":"Tidak ada sesi di tanggal ini."`)
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visitAt(next(time.Sunday), "19:00")),
		http.StatusUnprocessableEntity, `"name":"time","message":"Pilih salah satu sesinya."`)

	// What was agreed before can stay, and keeps its length until it is moved.
	stay := with(visitAt(next(time.Friday), "19:00"), map[string]any{"version": before.Version, "name": "Rina Ayu"})
	stayed := apitest.Read[reservations.Reservation](t, cafe.sari.Send(http.MethodPut, path(before.ID, ""), stay))
	if stayed.Time != "19:00" || stayed.End != "22:00" || stayed.Name != "Rina Ayu" {
		t.Errorf("got %+v", stayed)
	}
	move := with(visitAt(next(time.Saturday), "21:00"), map[string]any{"version": stayed.Version})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(before.ID, ""), move), http.StatusOK, `"time":"21:00","end":"23:00"`)
}

func TestScheduleMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	weekend := map[string]any{"weekdays": []int{5, 6}, "times": []string{"19:00", "23:00"}, "hours": 3, "notice": 24, "daysAhead": 14}
	for name, tt := range map[string]struct {
		replaced map[string]any
		want     string
	}{
		"no days":              {map[string]any{"weekdays": []int{}}, `"name":"weekdays","message":"Pilih paling sedikit satu hari."`},
		"not a day":            {map[string]any{"weekdays": []int{5, 7}}, `"name":"weekdays","message":"Pilih hari dari Minggu sampai Sabtu."`},
		"no times":             {map[string]any{"times": []string{}}, `"name":"times","message":"Wajib diisi."`},
		"not a time":           {map[string]any{"times": []string{"19:00", "malam"}}, `"name":"times","message":"“malam” bukan jam.`},
		"after midnight":       {map[string]any{"times": []string{"24:30"}}, `"name":"times"`},
		"overlapping sessions": {map[string]any{"times": []string{"21:00", "19:00"}}, `"name":"times","message":"Sesi jam 19:00 dan 21:00 bertabrakan, karena satu sesi 3 jam."`},
		"into the next day":    {map[string]any{"times": []string{"06:00", "19:00"}, "hours": 12}, `"name":"times","message":"Sesi jam 19:00 dan 06:00 bertabrakan, karena satu sesi 12 jam."`},
		"no hours":             {map[string]any{"hours": 0}, `"name":"hours","message":"Minimal 1."`},
		"a whole day":          {map[string]any{"hours": 24}, `"name":"hours","message":"Maksimal 12."`},
		"half an hour":         {map[string]any{"hours": 2.5}, `"name":"hours","message":"Isi dengan angka bulat."`},
		"a negative notice":    {map[string]any{"notice": -1}, `"name":"notice","message":"Minimal 0."`},
		"no days ahead":        {map[string]any{"daysAhead": 0}, `"name":"daysAhead","message":"Minimal 1."`},
		"too many days ahead":  {map[string]any{"daysAhead": 61}, `"name":"daysAhead","message":"Maksimal 60."`},
	} {
		t.Run(name, func(t *testing.T) {
			body := with(weekend, tt.replaced)
			apitest.Expect(t, cafe.dika.Send(http.MethodPut, "/reservations/settings/schedule", body), http.StatusUnprocessableEntity, tt.want)
		})
	}
}

func TestMessages(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	if got := cafe.options().Messages.Confirmed; !strings.Contains(got, "\nJadwal: {tanggal}, jam {jam} WIB.") {
		t.Errorf("to start with: %q", got)
	}
	texts := reservations.ReservationMessages{
		Confirmed: "Halo {nama} ({nomor}), sampai {tanggal} jam {jam} di {alamat}.\n\n{cerita}\n{menu} ",
		OnTheWay:  "",
		Declined:  "Maaf {nama}, {tanggal} jam {jam} belum bisa.",
	}
	cafe.save("/messages", texts)
	texts.Confirmed = strings.TrimSpace(texts.Confirmed)
	if got := cafe.options().Messages; got != texts {
		t.Errorf("got %+v, want %+v", got, texts)
	}

	// Customers would see anything else that is between braces.
	const all = "{nama}, {nomor}, {alamat}, {cerita}, {tanggal}, {jam}, {menu}, {harga}."
	for _, tt := range []struct{ field, text, known string }{
		{"confirmed", "Halo {nma}", all},
		{"confirmed", "Halo {nama", all},
		{"onTheWay", "Halo {na{jam}ma}", all},
		{"declined", "Maaf, {menu} habis", "{nama}, {tanggal}, {jam}."},
	} {
		body := map[string]any{"confirmed": "", "onTheWay": "", "declined": ""}
		body[tt.field] = tt.text
		want := fmt.Sprintf(`"name":%q,"message":"Yang bisa diisi otomatis di sini hanya %s"`, tt.field, tt.known)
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
	want := reservations.ReservationWebsite{ReplyTime: "Kami balas di jam buka."}
	if got := settings(); got != want {
		t.Errorf("to start with: %+v, want %+v", got, want)
	}

	cafe.save("/website", map[string]any{"replyTime": " Kami balas\nsebelum jam 10. "})
	want = reservations.ReservationWebsite{ReplyTime: "Kami balas sebelum jam 10."}
	if got := settings(); got != want {
		t.Errorf("got %+v, want %+v", got, want)
	}

	for name, tt := range map[string]struct{ replyTime, want string }{
		"no answer":     {" ", `"name":"replyTime","message":"Wajib diisi."`},
		"a long answer": {strings.Repeat("a", 101), `"name":"replyTime","message":"Maksimal 100 karakter."`},
	} {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"replyTime": tt.replyTime}
			apitest.Expect(t, cafe.dika.Send(http.MethodPut, "/reservations/settings/website", body), http.StatusUnprocessableEntity, tt.want)
		})
	}

	logged := `dika reservation_settings.edited {"changes": {"replyTime": {"to": "Kami balas sebelum jam 10.", "from": "Kami balas di jam buka."}}}`
	if got := cafe.ChangeLog("reservation_settings", 1); !slices.Equal(got, []string{logged}) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), logged)
	}
}

func TestClosing(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting, other := cafe.add(visit(day(2))), cafe.add(visit(day(5)))
	confirmed := cafe.confirm(cafe.add(visit(day(3))))
	cafe.confirm(cafe.add(visitAt(day(3), "16:00")))
	apitest.Expect(t, cafe.tryClose(day(2), day(4), " Libur Natal "), http.StatusNoContent, "")

	if got, want := cafe.closedDays(), map[string]string{day(2): "Libur Natal", day(3): "Libur Natal", day(4): "Libur Natal"}; !reflect.DeepEqual(got, want) {
		t.Errorf("closed on %v, want %v", got, want)
	}
	// The customers who were expected still have to hear about it.
	closing := cafe.closings()[0]
	want := reservations.Closing{ID: closing.ID, From: day(2), To: day(4), Reason: "Libur Natal", Booked: []string{day(2), day(3)}}
	if !reflect.DeepEqual(closing, want) {
		t.Errorf("got %+v, want %+v", closing, want)
	}

	// Nobody new can come, not even from another date.
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/reservations", visit(day(4))), http.StatusUnprocessableEntity, "Kafe tutup")
	move := with(visit(day(2)), map[string]any{"version": other.Version})
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(other.ID, ""), move), http.StatusUnprocessableEntity, "Kafe tutup")
	confirm := map[string]any{"version": waiting.Version, "bartenderId": cafe.bartender("Sari"), "items": cafe.items("Kopi susu")}
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), confirm), http.StatusConflict, "Kafe tutup")
	declined := cafe.setStatus(waiting, reservations.Declined)
	apitest.Expect(t, cafe.trySetStatus(declined, reservations.Waiting), http.StatusUnprocessableEntity, "Kafe tutup")

	// What was agreed before stays until the staff change it.
	edit := with(visit(day(3)), map[string]any{
		"version": confirmed.Version, "name": "Rani",
		"preparation": map[string]any{"bartenderId": confirmed.BartenderID, "items": cafe.items("Kopi susu")},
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
	cafe := openAsItStarts(t)
	schedule := map[string]any{"weekdays": []int{0, 5, 6}, "times": []string{"19:00", "22:00"}, "hours": 2, "notice": 48, "daysAhead": 21}
	cafe.save("/schedule", schedule)
	cafe.save("/schedule", schedule)
	messages := cafe.options().Messages
	messages.OnTheWay = "Sedang di jalan!"
	cafe.save("/messages", messages)
	want := []string{
		`dika reservation_settings.edited {"changes": {"hours": {"to": 2, "from": 3}, "times": {"to": ["19:00", "22:00"], "from": ["19:00", "23:00"]}, "notice": {"to": 48, "from": 24}, "weekdays": {"to": [0, 5, 6], "from": [5, 6]}, "daysAhead": {"to": 21, "from": 14}}}`,
		`dika reservation_settings.edited {"changes": {"onTheWayMessage": {"to": "Sedang di jalan!", "from": "Halo {nama}, bartender kami sedang menuju alamatmu. Sampai ketemu sebentar lagi!"}}}`,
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
