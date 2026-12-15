package reservations_test

import (
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/reservations"
)

// request is what a customer fills in on the website.
func request(date string) map[string]any {
	return map[string]any{
		"date": date, "time": "13:00", "name": "Rina",
		"whatsapp": "0812-3456-7890", "story": "Lagi capek kuliah.",
	}
}

func calendarOf(t *testing.T, website apitest.Device) reservations.Calendar {
	t.Helper()
	answer := website.Send(http.MethodGet, "/reservations/calendar", nil)
	apitest.Expect(t, answer, http.StatusOK, "")
	return apitest.Read[reservations.Calendar](t, answer)
}

func TestCalendar(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	cafe.add(with(visit(day(2)), map[string]any{"name": "Sekar"}))
	apitest.Expect(t, cafe.tryClose(day(3), day(3), "Renovasi dapur"), http.StatusNoContent, "")
	// Midnight has always passed, so the calendar starts tomorrow.
	cafe.save("/schedule", map[string]any{"times": []string{"00:00"}, "places": 1})
	cafe.save("/website", map[string]any{"daysAhead": 4, "delivery": true, "replyTime": "Kami balas sebelum jam 10."})

	answer := website.Send(http.MethodGet, "/reservations/calendar", nil)
	want := reservations.Calendar{
		Days: []reservations.CalendarDay{
			{Date: day(1), Status: "open", Times: []string{"00:00"}},
			{Date: day(2), Status: "full", Times: []string{}},
			{Date: day(3), Status: "closed", Times: []string{}},
			{Date: day(4), Status: "open", Times: []string{"00:00"}},
		},
		Times:     []string{"00:00"},
		Places:    1,
		Delivery:  true,
		ReplyTime: "Kami balas sebelum jam 10.",
	}
	if got := apitest.Read[reservations.Calendar](t, answer); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
	// Nothing about other people, and nothing that only the staff may know.
	for _, secret := range []string{"Sekar", "Renovasi", "taken"} {
		if strings.Contains(answer.Body, secret) {
			t.Errorf("the calendar shows %q: %s", secret, answer.Body)
		}
	}
}

func TestCalendarOffersTheTimesThatAreLeftToday(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	now := time.Now()
	if wib.Clock(now) >= "23:58" {
		t.Skip("the times would be over before the calendar is loaded")
	}
	cafe.save("/schedule", map[string]any{"times": []string{"00:00", "23:59"}, "places": 5})

	today := calendarOf(t, cafe.Website()).Days[0]
	if today.Date != day(0) || !reflect.DeepEqual(today.Times, []string{"23:59"}) {
		t.Errorf("today is %+v", today)
	}
}

func TestRequestFromTheWebsite(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	sent := with(request(day(1)), map[string]any{
		"name":     " Rina\x00 ",
		"whatsapp": "+62 812-3456-7890",
		"story":    "Lagi capek kuliah.\r\nTugas numpuk.\x00",
	})
	apitest.Expect(t, cafe.Website().Send(http.MethodPost, "/reservations", sent), http.StatusCreated, "")

	found := cafe.list("?date=" + day(1))
	if len(found) != 1 {
		t.Fatalf("found %+v", found)
	}
	got := found[0]
	want := reservations.Reservation{
		ID: got.ID, Version: 1, Status: reservations.Waiting,
		Next: []reservations.Status{reservations.Declined, reservations.Cancelled}, Editable: true,
		Date: day(1), Time: "13:00", Name: "Rina", WhatsApp: "6281234567890",
		Story: "Lagi capek kuliah.\nTugas numpuk.",
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}

	// Everyone in the back office hears that it came in, and it takes a place.
	news := apitest.Read[reservations.ReservationNews](t, cafe.dika.Send(http.MethodGet, "/reservations/news", nil))
	if news.Waiting != 1 || news.Newest != got.ID {
		t.Errorf("Dika gets %+v", news)
	}
	if taken := cafe.taken(1)[1]; taken != 1 {
		t.Errorf("%d places are taken", taken)
	}
}

func TestRequestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	apitest.Expect(t, cafe.tryClose(day(3), day(3), ""), http.StatusNoContent, "")
	for range 5 {
		cafe.add(visit(day(4)))
	}

	visitors := 0
	for name, tt := range map[string]struct {
		replaced map[string]any
		want     string
	}{
		"no number":          {map[string]any{"whatsapp": " "}, `"name":"whatsapp","message":"Isi nomor WhatsApp-mu`},
		"not a number":       {map[string]any{"whatsapp": "rina@mail.com"}, `"name":"whatsapp","message":"Cek lagi nomornya`},
		"no name":            {map[string]any{"name": "\x00"}, `"name":"name"`},
		"no story":           {map[string]any{"story": "\n"}, `"name":"story","message":"Cerita sedikit dulu`},
		"a long story":       {map[string]any{"story": strings.Repeat("a", 501)}, `"name":"story","message":"Maksimal 500 karakter."`},
		"a delivery":         {map[string]any{"delivery": true, "address": "Jl. Kenanga 5"}, `"name":"delivery"`},
		"a time not offered": {map[string]any{"time": "14:00"}, `"name":"time","message":"Pilih jamnya`},
		"yesterday":          {map[string]any{"date": day(-1)}, `"name":"date","message":"Tanggal ini tidak bisa dipilih`},
		"too far ahead":      {map[string]any{"date": day(15)}, `"name":"date","message":"Tanggal ini tidak bisa dipilih`},
		"not a date":         {map[string]any{"date": "2026-02-30"}, `"name":"date"`},
		"a closed day":       {map[string]any{"date": day(3)}, `"name":"date","message":"Kafe tutup`},
		"a full day":         {map[string]any{"date": day(4)}, `"name":"date","message":"Tanggal ini sudah penuh."`},
	} {
		// Each one comes from someone else, so that none of them is held up.
		visitors++
		visitor := website.With("CF-Connecting-IP", fmt.Sprintf("203.0.113.%d", visitors))
		t.Run(name, func(t *testing.T) {
			sent := with(request(day(1)), tt.replaced)
			apitest.Expect(t, visitor.Send(http.MethodPost, "/reservations", sent), http.StatusUnprocessableEntity, tt.want)
		})
	}
	if found := cafe.list("?date=" + day(1)); len(found) != 0 {
		t.Errorf("saved %+v", found)
	}
}

func TestTimeThatHasPassedToday(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	if wib.Clock(time.Now()) >= "23:58" {
		t.Skip("today would be over before the request is sent")
	}
	cafe.save("/schedule", map[string]any{"times": []string{"00:00", "23:59"}, "places": 5})

	over := with(request(day(0)), map[string]any{"time": "00:00"})
	apitest.Expect(t, cafe.Website().Send(http.MethodPost, "/reservations", over), http.StatusUnprocessableEntity, `"name":"time","message":"Jam ini sudah lewat`)
}

func TestOneRequestPerNumberADay(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	send := func(fields map[string]any) apitest.Response {
		t.Helper()
		return website.Send(http.MethodPost, "/reservations", fields)
	}

	apitest.Expect(t, send(request(day(1))), http.StatusCreated, "")
	again := with(request(day(1)), map[string]any{"time": "16:00", "whatsapp": "+62 812 3456 7890"})
	apitest.Expect(t, send(again), http.StatusUnprocessableEntity, `"name":"whatsapp","message":"Nomor ini sudah punya reservasi`)
	apitest.Expect(t, send(with(request(day(1)), map[string]any{"whatsapp": "0813-1111-2222"})), http.StatusCreated, "")
	apitest.Expect(t, send(request(day(2))), http.StatusCreated, "")

	// It can be sent again once the first is no longer expected.
	first := cafe.list("?date=" + day(1))[0]
	cafe.setStatus(first, reservations.Declined)
	apitest.Expect(t, send(again), http.StatusCreated, "")

	// What the staff wrote down counts too.
	cafe.add(visit(day(3)))
	apitest.Expect(t, website.With("CF-Connecting-IP", "198.51.100.9").Send(http.MethodPost, "/reservations", request(day(3))),
		http.StatusUnprocessableEntity, "Nomor ini sudah punya reservasi")
}

func TestDeliveryFromTheWebsite(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	cafe.save("/website", map[string]any{"daysAhead": 14, "delivery": true, "replyTime": "Kami balas di jam buka."})

	sent := with(request(day(1)), map[string]any{"delivery": true})
	apitest.Expect(t, website.Send(http.MethodPost, "/reservations", sent), http.StatusUnprocessableEntity, `"name":"address"`)
	sent["address"] = "Jl. Kenanga 5\nBandung"
	apitest.Expect(t, website.Send(http.MethodPost, "/reservations", sent), http.StatusCreated, "")

	got := cafe.list("?date=" + day(1))[0]
	if !got.Delivery || got.Address != "Jl. Kenanga 5\nBandung" {
		t.Errorf("got %+v", got)
	}
}

func TestLastPlaceGoesToOneOfTwentyCustomers(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	website := cafe.Website()
	for range 4 {
		cafe.add(visit(day(1)))
	}

	added := 0
	for _, answer := range cafe.ManyAtOnce(20, "reservations", func(i int) apitest.Response {
		customer := website.With("CF-Connecting-IP", fmt.Sprintf("203.0.113.%d", i+1))
		sent := with(request(day(1)), map[string]any{"whatsapp": fmt.Sprintf("0812-3456-%04d", i)})
		return customer.Send(http.MethodPost, "/reservations", sent)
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
