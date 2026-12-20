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

// Sessions are handed out in the order that requests come in: each one gets the
// first session that is still free, see nextSession. Staff can also give one
// themselves.

// maxDays keeps a calendar from asking for years at once.
const maxDays = 62

var (
	errSessionTaken  = apierror.Invalid("time", "Sesi ini sudah terisi. Pilih sesi lain, ya.")
	errNoSessionDay  = apierror.Invalid("date", "Tidak ada sesi di tanggal ini.")
	errNoSessionTime = apierror.Invalid("time", "Pilih salah satu sesinya.")
	errClosedDay     = apierror.Invalid("date", "Kafe tutup di tanggal ini.")
	errTooManyDays   = apierror.New(http.StatusUnprocessableEntity, "Pilih paling banyak dua bulan.")
)

type ReservationDay struct {
	Date     string               `json:"date" format:"date"`
	Sessions []ReservationSession `json:"sessions" doc:"The sessions of this day, in order. Empty on a day without sessions"`
	Taken    int                  `json:"taken" doc:"Reservations on this day that take their session, also at a time that is no longer one. Declined and cancelled ones do not"`
	Closed   bool                 `json:"closed" doc:"Whether the café is closed. Reservations from before that can still be there"`
	Reason   string               `json:"reason" doc:"Why it is closed. Empty if nobody wrote it down"`
}

// ReservationSession is a time that one reservation can have.
type ReservationSession struct {
	Time  string `json:"time" doc:"When it starts, such as 19:00, in WIB"`
	End   string `json:"end" doc:"When it ends, in WIB. It can be on the next day"`
	Taken bool   `json:"taken" doc:"Whether a reservation has it"`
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
	settings, err := getSettings(ctx, s.queries)
	if err != nil {
		return nil, err
	}
	return listDays(ctx, s.queries, settings.Schedule, first, count)
}

// listDays returns a number of days in a row. The first one is given as the
// moment it starts.
func listDays(ctx context.Context, queries *dbgen.Queries, schedule ReservationSchedule, first time.Time, count int) ([]ReservationDay, error) {
	moments, err := queries.ListTakenSessions(ctx, dbgen.ListTakenSessionsParams{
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

	takenOn := map[string]int{}
	takenAt := map[int64]bool{}
	for _, moment := range moments {
		takenOn[wib.Date(moment)]++
		takenAt[moment.Unix()] = true
	}
	days := make([]ReservationDay, count)
	for i := range days {
		date := wib.Date(first.AddDate(0, 0, i))
		days[i] = ReservationDay{Date: date, Sessions: sessionsOn(schedule, date), Taken: takenOn[date]}
		for j, session := range days[i].Sessions {
			start, _ := wib.At(date, session.Time)
			days[i].Sessions[j].Taken = takenAt[start.Unix()]
		}
		for _, closing := range closings {
			if closing.covers(date) {
				days[i].Closed = true
				days[i].Reason = cmp.Or(days[i].Reason, closing.Reason)
			}
		}
	}
	return days, nil
}

// sessionsOn returns the sessions that a date has by the schedule, as if none of
// them were taken.
func sessionsOn(schedule ReservationSchedule, date string) []ReservationSession {
	sessions := []ReservationSession{}
	midnight, err := wib.At(date, "00:00")
	if err != nil || !schedule.hasSessionsOn(midnight.Weekday()) {
		return sessions
	}
	for _, clock := range schedule.Times {
		start, err := wib.At(date, clock)
		if err != nil {
			continue
		}
		sessions = append(sessions, ReservationSession{Time: clock, End: wib.Clock(start.Add(schedule.length()))})
	}
	return sessions
}

// nextSession returns the session that a request gets at a moment: the first
// free one on a day that is not closed, which starts at least the notice later.
// The days are the ones that the café hands out, in order.
func nextSession(days []ReservationDay, notice time.Duration, now time.Time) (time.Time, bool) {
	earliest := now.Add(notice)
	for _, day := range days {
		if day.Closed {
			continue
		}
		for _, session := range day.Sessions {
			start, err := wib.At(day.Date, session.Time)
			if err == nil && !session.Taken && !start.Before(earliest) {
				return start, true
			}
		}
	}
	return time.Time{}, false
}

// firstFreeSession returns the session that a request gets now. It is false when
// every session that the café hands out is taken.
func firstFreeSession(ctx context.Context, queries *dbgen.Queries, schedule ReservationSchedule, now time.Time) (time.Time, bool, error) {
	days, err := listDays(ctx, queries, schedule, wib.Midnight(now), int(schedule.DaysAhead))
	if err != nil {
		return time.Time{}, false, err
	}
	start, ok := nextSession(days, time.Duration(schedule.Notice)*time.Hour, now)
	return start, ok, nil
}

func getDay(ctx context.Context, queries *dbgen.Queries, date string) (ReservationDay, error) {
	start, err := wib.At(date, "00:00")
	if err != nil {
		return ReservationDay{}, err
	}
	settings, err := getSettings(ctx, queries)
	if err != nil {
		return ReservationDay{}, err
	}
	days, err := listDays(ctx, queries, settings.Schedule, start, 1)
	if err != nil {
		return ReservationDay{}, err
	}
	return days[0], nil
}

// takeSession makes sure that nobody has the session that starts at that moment
// yet. Its lock keeps one session from going to two people at once.
func takeSession(ctx context.Context, queries *dbgen.Queries, startsAt time.Time) error {
	if err := queries.LockSessions(ctx); err != nil {
		return err
	}
	day, err := getDay(ctx, queries, wib.Date(startsAt))
	if err != nil {
		return err
	}
	if day.Closed {
		return errClosedDay
	}
	taken, err := queries.IsSessionTaken(ctx, startsAt)
	if err != nil {
		return err
	}
	if taken {
		return errSessionTaken
	}
	return nil
}

// checkSession makes sure that a date and a time are one of the sessions.
func checkSession(schedule ReservationSchedule, date, clock string) error {
	sessions := sessionsOn(schedule, date)
	if len(sessions) == 0 {
		return errNoSessionDay
	}
	if !slices.ContainsFunc(sessions, func(session ReservationSession) bool { return session.Time == clock }) {
		return errNoSessionTime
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
