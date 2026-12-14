package reservations

import (
	"cmp"
	"context"
	"net/http"
	"slices"
	"time"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// maxDays keeps a calendar from asking for years at once.
const maxDays = 62

var (
	errFull        = apierror.Invalid("date", "Tanggal ini sudah penuh.")
	errClosedDay   = apierror.Invalid("date", "Kafe tutup di tanggal ini.")
	errTooManyDays = apierror.New(http.StatusUnprocessableEntity, "Pilih paling banyak dua bulan.")
)

type ReservationDay struct {
	Date   string `json:"date" format:"date"`
	Taken  int    `json:"taken" doc:"Places that are taken. Declined and cancelled reservations do not take one"`
	Places int    `json:"places" doc:"Places on this day"`
	Closed bool   `json:"closed" doc:"Whether the café is closed. Reservations from before that can still be there"`
	Reason string `json:"reason" doc:"Why it is closed. Empty if nobody wrote it down"`
}

// days returns every day from one date to another.
func (s *Service) days(ctx context.Context, from, to string) ([]ReservationDay, error) {
	first, err := wib.At(from, "00:00")
	if err != nil {
		return nil, err
	}
	last, err := wib.At(to, "00:00")
	if err != nil {
		return nil, err
	}
	count := int(last.Sub(first)/(24*time.Hour)) + 1
	if count < 1 || count > maxDays {
		return nil, errTooManyDays
	}
	return listDays(ctx, s.queries, first, count)
}

// listDays returns a number of days in a row. The first one is given as the
// moment it starts.
func listDays(ctx context.Context, queries *dbgen.Queries, first time.Time, count int) ([]ReservationDay, error) {
	settings, err := getSettings(ctx, queries)
	if err != nil {
		return nil, err
	}
	moments, err := queries.ListPlacesTaken(ctx, dbgen.ListPlacesTakenParams{
		FromMoment:  first,
		UntilMoment: first.AddDate(0, 0, count),
	})
	if err != nil {
		return nil, err
	}
	closings, err := findClosings(ctx, queries, dbgen.ListClosingsParams{
		FromDay:  first,
		UntilDay: new(first.AddDate(0, 0, count-1)),
	})
	if err != nil {
		return nil, err
	}

	taken := map[string]int{}
	for _, moment := range moments {
		taken[wib.Date(moment)]++
	}
	days := make([]ReservationDay, count)
	for i := range days {
		date := wib.Date(first.AddDate(0, 0, i))
		days[i] = ReservationDay{Date: date, Taken: taken[date], Places: int(settings.Schedule.Places)}
		for _, closing := range closings {
			if closing.covers(date) {
				days[i].Closed = true
				days[i].Reason = cmp.Or(days[i].Reason, closing.Reason)
			}
		}
	}
	return days, nil
}

func getDay(ctx context.Context, queries *dbgen.Queries, date string) (ReservationDay, error) {
	start, err := wib.At(date, "00:00")
	if err != nil {
		return ReservationDay{}, err
	}
	days, err := listDays(ctx, queries, start, 1)
	if err != nil {
		return ReservationDay{}, err
	}
	return days[0], nil
}

// takePlace makes sure that someone can still come on the date. Its lock keeps
// the last place from going to two people at once.
func takePlace(ctx context.Context, queries *dbgen.Queries, date string) error {
	if err := queries.LockReservationDay(ctx, date); err != nil {
		return err
	}
	day, err := getDay(ctx, queries, date)
	if err != nil {
		return err
	}
	if day.Closed {
		return errClosedDay
	}
	if day.Taken >= day.Places {
		return errFull
	}
	return nil
}

// checkDate also keeps out years that are typed wrong. The field is the one that
// the date comes from.
func checkDate(field, date string) error {
	now := time.Now()
	if date < wib.Date(now) || date > wib.Date(now.AddDate(1, 0, 0)) {
		return apierror.Invalid(field, "Pilih tanggal mulai hari ini, paling jauh setahun lagi.")
	}
	return nil
}

func checkTime(ctx context.Context, queries *dbgen.Queries, clock string) error {
	settings, err := getSettings(ctx, queries)
	if err != nil {
		return err
	}
	if !slices.Contains(settings.Schedule.Times, clock) {
		return apierror.Invalid("time", "Pilih jamnya.")
	}
	return nil
}
