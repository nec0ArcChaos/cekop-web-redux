package reservations

import (
	"context"
	"net/http"
	"slices"
	"time"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// The website offers the same times and places, see
// apps/landing/src/config/site.ts.
const placesPerDay = 5

var times = []string{"10:00", "13:00", "16:00", "19:00"}

// maxDays keeps a calendar from asking for years at once.
const maxDays = 62

var (
	errFull        = apierror.Invalid("date", "Tanggal ini sudah penuh.")
	errTooManyDays = apierror.New(http.StatusUnprocessableEntity, "Pilih paling banyak dua bulan.")
)

type ReservationDay struct {
	Date   string `json:"date" format:"date"`
	Taken  int    `json:"taken" doc:"Places that are taken. Declined and cancelled reservations do not take one"`
	Places int    `json:"places" doc:"Places on this day"`
}

// days returns every day from one date to another.
func (s *Service) days(ctx context.Context, from, to string) ([]ReservationDay, error) {
	start, err := wib.At(from, "00:00")
	if err != nil {
		return nil, err
	}
	end, err := wib.At(to, "00:00")
	if err != nil {
		return nil, err
	}
	count := int(end.Sub(start)/(24*time.Hour)) + 1
	if count < 1 || count > maxDays {
		return nil, errTooManyDays
	}

	taken, err := countPlaces(ctx, s.queries, start, count)
	if err != nil {
		return nil, err
	}
	days := make([]ReservationDay, count)
	for i := range days {
		date := wib.Date(start.AddDate(0, 0, i))
		days[i] = ReservationDay{Date: date, Taken: taken[date], Places: placesPerDay}
	}
	return days, nil
}

// takePlace makes sure that there is room on the day. Its lock keeps the last
// place from going to two people at once.
func takePlace(ctx context.Context, queries *dbgen.Queries, startsAt time.Time) error {
	date := wib.Date(startsAt)
	if err := queries.LockReservationDay(ctx, date); err != nil {
		return err
	}
	taken, err := countPlaces(ctx, queries, wib.Midnight(startsAt), 1)
	if err != nil {
		return err
	}
	if taken[date] >= placesPerDay {
		return errFull
	}
	return nil
}

// countPlaces returns how many places are taken, by date.
func countPlaces(ctx context.Context, queries *dbgen.Queries, start time.Time, days int) (map[string]int, error) {
	moments, err := queries.ListPlacesTaken(ctx, dbgen.ListPlacesTakenParams{
		FromMoment:  start,
		UntilMoment: start.AddDate(0, 0, days),
	})
	if err != nil {
		return nil, err
	}
	taken := map[string]int{}
	for _, moment := range moments {
		taken[wib.Date(moment)]++
	}
	return taken, nil
}

// checkDate also keeps out years that are typed wrong.
func checkDate(date string) error {
	now := time.Now()
	if date < wib.Date(now) || date > wib.Date(now.AddDate(1, 0, 0)) {
		return apierror.Invalid("date", "Pilih tanggal mulai hari ini, paling jauh setahun lagi.")
	}
	return nil
}

func checkTime(clock string) error {
	if !slices.Contains(times, clock) {
		return apierror.Invalid("time", "Pilih jamnya.")
	}
	return nil
}
