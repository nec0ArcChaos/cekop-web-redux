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

// request is what a customer fills in on the website.
func request() map[string]any {
	return map[string]any{
		"name": "Rina", "whatsapp": "0812-3456-7890",
		"address": "Jl. Kenanga 5", "story": "Lagi capek kuliah.",
	}
}

// oneSessionADay makes the café hand out one session a day, at midnight, at
// least a day after a request comes in and until a number of days from today.
// The first request then gets the session of the day after tomorrow, the next
// one the session of the day after that, and so on.
func (c cafe) oneSessionADay(daysAhead int) {
	c.t.Helper()
	if wib.Clock(time.Now()) >= "23:58" {
		c.t.Skip("the day would be over before the requests are sent")
	}
	c.Exec("UPDATE reservation_settings SET weekdays = '{0,1,2,3,4,5,6}', times = '{00:00}', notice_hours = 24, days_ahead = $1", daysAhead)
}

// names returns who has a reservation on a date, in order.
func (c cafe) names(date string) []string {
	c.t.Helper()
	var names []string
	for _, one := range c.list("?date=" + date) {
		names = append(names, one.Name)
	}
	return names
}

func availabilityOf(t *testing.T, website apitest.Device) reservations.Availability {
	t.Helper()
	answer := website.Send(http.MethodGet, "/reservations/availability", nil)
	apitest.Expect(t, answer, http.StatusOK, "")
	return apitest.Read[reservations.Availability](t, answer)
}

func TestAvailability(t *testing.T) {
	t.Parallel()
	cafe := openAsItStarts(t)
	cafe.save("/website", map[string]any{"replyTime": "Kami balas sebelum jam 10."})

	want := reservations.Availability{
		Open:      true,
		Weekdays:  []int32{5, 6},
		Times:     []string{"19:00", "23:00"},
		Hours:     3,
		ReplyTime: "Kami balas sebelum jam 10.",
	}
	if got := availabilityOf(t, cafe.Website()); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestNoAvailabilityWhenEverySessionIsTaken(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	cafe.oneSessionADay(5)
	cafe.add(with(visitAt(day(2), "00:00"), map[string]any{"name": "Sekar"}))
	apitest.Expect(t, cafe.tryClose(day(3), day(3), "Renovasi dapur"), http.StatusNoContent, "")

	answer := website.Send(http.MethodGet, "/reservations/availability", nil)
	if got := apitest.Read[reservations.Availability](t, answer); !got.Open {
		t.Errorf("the session in four days is free, but got %+v", got)
	}
	// Nothing about other people, and nothing that only the staff may know.
	for _, secret := range []string{"Sekar", "Renovasi", day(2), day(3)} {
		if strings.Contains(answer.Body, secret) {
			t.Errorf("the website gets to know %q: %s", secret, answer.Body)
		}
	}

	// The session of tomorrow is still free, but it is less than a day away.
	cafe.add(visitAt(day(4), "00:00"))
	if got := availabilityOf(t, website); got.Open {
		t.Errorf("every session is taken or closed, but got %+v", got)
	}
}

func TestRequestFromTheWebsite(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.oneSessionADay(14)
	sent := map[string]any{
		"name":     " Rina\x00 ",
		"whatsapp": "+62 812-3456-7890",
		"address":  " Jl. Kenanga 5\r\nBandung ",
		"story":    "Lagi capek kuliah.\r\nTugas numpuk.\x00",
	}
	answer := cafe.Website().Send(http.MethodPost, "/reservations", sent)
	apitest.Expect(t, answer, http.StatusCreated, "")
	// The customer only hears about the session when the café confirms it.
	if strings.Contains(answer.Body, day(2)) {
		t.Errorf("the answer tells the session: %s", answer.Body)
	}

	found := cafe.list("?date=" + day(2))
	if len(found) != 1 {
		t.Fatalf("found %+v", found)
	}
	got := found[0]
	want := reservations.Reservation{
		ID: got.ID, Version: 1, Status: reservations.Waiting,
		Next: []reservations.Status{reservations.Declined, reservations.Cancelled}, Editable: true,
		Date: day(2), Time: "00:00", End: "03:00", Name: "Rina", WhatsApp: "6281234567890",
		Address: "Jl. Kenanga 5\nBandung", Story: "Lagi capek kuliah.\nTugas numpuk.",
		Items: []reservations.ReservationItem{},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}

	// Everyone in the back office hears that it came in.
	news := apitest.Read[reservations.ReservationNews](t, cafe.dika.Send(http.MethodGet, "/reservations/news", nil))
	if news.Waiting != 1 || news.Newest != got.ID {
		t.Errorf("Dika gets %+v", news)
	}
}

// First come, first served.
func TestSessionsAreHandedOutInOrder(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	cafe.oneSessionADay(6)
	apitest.Expect(t, cafe.tryClose(day(3), day(3), ""), http.StatusNoContent, "")
	cafe.add(with(visitAt(day(4), "00:00"), map[string]any{"name": "Dewi"}))
	send := func(name, number string) apitest.Response {
		t.Helper()
		sent := with(request(), map[string]any{"name": name, "whatsapp": number})
		return website.Send(http.MethodPost, "/reservations", sent)
	}

	apitest.Expect(t, send("Rina", "0812-1111-0001"), http.StatusCreated, "")
	apitest.Expect(t, send("Bayu", "0812-1111-0002"), http.StatusCreated, "")
	apitest.Expect(t, send("Sekar", "0812-1111-0003"), http.StatusUnprocessableEntity, `"detail":"Maaf, semua sesi untuk sekarang sudah terisi.`)
	for date, want := range map[string][]string{day(1): nil, day(2): {"Rina"}, day(4): {"Dewi"}, day(5): {"Bayu"}} {
		if got := cafe.names(date); !slices.Equal(got, want) {
			t.Errorf("on %s: %v, want %v", date, got, want)
		}
	}

	// A session that the café declines goes to whoever asks next.
	cafe.setStatus(cafe.list("?date=" + day(2))[0], reservations.Declined)
	apitest.Expect(t, send("Sekar", "0812-1111-0003"), http.StatusCreated, "")
	if got, want := cafe.names(day(2)), []string{"Rina", "Sekar"}; !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

// With the settings that the café starts with, a request gets one of the
// sessions on a Friday or a Saturday, at least a day later.
func TestRequestGetsASessionOnTheWeekend(t *testing.T) {
	t.Parallel()
	cafe := openAsItStarts(t)
	sentAt := time.Now()
	apitest.Expect(t, cafe.Website().Send(http.MethodPost, "/reservations", request()), http.StatusCreated, "")

	waiting := cafe.list("/waiting")
	if len(waiting) != 1 {
		t.Fatalf("waiting: %+v", waiting)
	}
	got := waiting[0]
	startsAt, err := wib.At(got.Date, got.Time)
	if err != nil {
		t.Fatal(err)
	}
	if weekday := startsAt.Weekday(); weekday != time.Friday && weekday != time.Saturday {
		t.Errorf("got a session on %s %s", weekday, got.Date)
	}
	if end := map[string]string{"19:00": "22:00", "23:00": "02:00"}[got.Time]; end == "" || got.End != end {
		t.Errorf("got the session from %s to %s", got.Time, got.End)
	}
	if away := startsAt.Sub(sentAt); away < 24*time.Hour || away > 7*24*time.Hour {
		t.Errorf("got a session that starts %s after the request", away)
	}
}

func TestRequestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()

	visitors := 0
	for name, tt := range map[string]struct {
		replaced map[string]any
		want     string
	}{
		"no name":            {map[string]any{"name": "\x00"}, `"name":"name","message":"Isi namamu dulu ya."`},
		"a long name":        {map[string]any{"name": strings.Repeat("a", 41)}, `"name":"name","message":"Maksimal 40 karakter."`},
		"no number":          {map[string]any{"whatsapp": " "}, `"name":"whatsapp","message":"Isi nomor WhatsApp-mu`},
		"not a number":       {map[string]any{"whatsapp": "rina@mail.com"}, `"name":"whatsapp","message":"Cek lagi nomornya`},
		"no address":         {map[string]any{"address": " \n "}, `"name":"address","message":"Tulis alamatnya dulu ya."`},
		"a long address":     {map[string]any{"address": strings.Repeat("a", 301)}, `"name":"address","message":"Maksimal 300 karakter."`},
		"no story":           {map[string]any{"story": "\n"}, `"name":"story","message":"Cerita sedikit dulu`},
		"a long story":       {map[string]any{"story": strings.Repeat("a", 501)}, `"name":"story","message":"Maksimal 500 karakter."`},
		"choosing a session": {map[string]any{"date": day(2)}, `"name":"date"`},
	} {
		// Each one comes from someone else, so that none of them is held up.
		visitors++
		visitor := website.With("CF-Connecting-IP", fmt.Sprintf("203.0.113.%d", visitors))
		t.Run(name, func(t *testing.T) {
			sent := with(request(), tt.replaced)
			apitest.Expect(t, visitor.Send(http.MethodPost, "/reservations", sent), http.StatusUnprocessableEntity, tt.want)
		})
	}
	if found := cafe.list("/waiting"); len(found) != 0 {
		t.Errorf("saved %+v", found)
	}
}

func TestOneOpenReservationPerNumber(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	cafe.oneSessionADay(14)
	send := func(fields map[string]any) apitest.Response {
		t.Helper()
		return website.Send(http.MethodPost, "/reservations", fields)
	}
	again := with(request(), map[string]any{"whatsapp": "+62 812 3456 7890", "story": "Ada yang lupa kuceritakan."})

	apitest.Expect(t, send(request()), http.StatusCreated, "")
	apitest.Expect(t, send(again), http.StatusUnprocessableEntity, `"name":"whatsapp","message":"Nomor ini sudah punya reservasi`)
	apitest.Expect(t, send(with(request(), map[string]any{"whatsapp": "0813-1111-2222"})), http.StatusCreated, "")

	// It can be sent again once the first visit is over, or after the café
	// declined it.
	cafe.setStatus(cafe.confirm(cafe.list("?date=" + day(2))[0]), reservations.Done)
	apitest.Expect(t, send(again), http.StatusCreated, "")
	cafe.setStatus(cafe.list("?date=" + day(4))[0], reservations.Declined)
	apitest.Expect(t, send(again), http.StatusCreated, "")

	// What the staff wrote down counts too.
	cafe.add(with(visitAt(day(10), "00:00"), map[string]any{"whatsapp": "0814-5555-6666"}))
	someoneElse := website.With("CF-Connecting-IP", "198.51.100.9")
	apitest.Expect(t, someoneElse.Send(http.MethodPost, "/reservations", with(request(), map[string]any{"whatsapp": "0814 5555 6666"})),
		http.StatusUnprocessableEntity, "Nomor ini sudah punya reservasi")
}

func TestLastSessionGoesToOneOfTwentyCustomers(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	cafe.oneSessionADay(4)
	cafe.add(visitAt(day(2), "00:00"))

	added := 0
	for _, answer := range cafe.ManyAtOnce(20, "reservations", func(i int) apitest.Response {
		customer := website.With("CF-Connecting-IP", fmt.Sprintf("203.0.113.%d", i+1))
		sent := with(request(), map[string]any{"whatsapp": fmt.Sprintf("0812-3456-%04d", i)})
		return customer.Send(http.MethodPost, "/reservations", sent)
	}) {
		if answer.Status == http.StatusCreated {
			added++
		} else {
			apitest.Expect(t, answer, http.StatusUnprocessableEntity, "semua sesi untuk sekarang sudah terisi")
		}
	}
	if got := cafe.taken(3)[3]; added != 1 || got != 1 {
		t.Errorf("%d got the last session, and %d reservations take it", added, got)
	}
}
