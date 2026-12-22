package reservations

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

// ReservationSettings is what the café can change by itself.
type ReservationSettings struct {
	Schedule ReservationSchedule `json:"schedule"`
	Messages ReservationMessages `json:"messages"`
	Website  ReservationWebsite  `json:"website"`
	Price    ReservationPrice    `json:"price"`
}

// ReservationPrice is what a visit costs on top of the menu. Only owners change
// it, as they are the only ones who change prices.
type ReservationPrice struct {
	Fee int64 `json:"fee" minimum:"0" maximum:"100000000" doc:"In rupiah. A change counts for reservations that are confirmed after it"`
}

// ReservationSchedule says which sessions there are, and which of them a request
// can get, see nextSession. Each session takes one reservation.
type ReservationSchedule struct {
	Weekdays  []int32  `json:"weekdays" doc:"The days with sessions: 0 is Sunday and 6 is Saturday"`
	Times     []string `json:"times" doc:"When the sessions start, in WIB. Can be written as 19:00 or 19.00, in any order"`
	Hours     int32    `json:"hours" minimum:"1" maximum:"12" doc:"How long a session lasts"`
	Notice    int32    `json:"notice" minimum:"0" maximum:"336" doc:"How many hours after a request its session starts, at least"`
	DaysAhead int32    `json:"daysAhead" minimum:"1" maximum:"60" doc:"How far ahead sessions are handed out, counted from today"`
}

func (schedule ReservationSchedule) length() time.Duration {
	return time.Duration(schedule.Hours) * time.Hour
}

func (schedule ReservationSchedule) hasSessionsOn(day time.Weekday) bool {
	return slices.Contains(schedule.Weekdays, int32(day))
}

// clean returns the schedule as it will be saved.
func (schedule ReservationSchedule) clean() (ReservationSchedule, error) {
	weekdays := slices.Clone(schedule.Weekdays)
	slices.Sort(weekdays)
	schedule.Weekdays = slices.Compact(weekdays)
	if len(schedule.Weekdays) == 0 {
		return schedule, apierror.Invalid("weekdays", "Pilih paling sedikit satu hari.")
	}
	if schedule.Weekdays[0] < 0 || schedule.Weekdays[len(schedule.Weekdays)-1] > 6 {
		return schedule, apierror.Invalid("weekdays", "Pilih hari dari Minggu sampai Sabtu.")
	}

	if len(schedule.Times) == 0 {
		return schedule, apierror.Invalid("times", "Wajib diisi.")
	}
	starts := make([]time.Time, len(schedule.Times))
	for i, written := range schedule.Times {
		clock, err := time.Parse("15:04", strings.Replace(written, ".", ":", 1))
		if err != nil {
			return schedule, apierror.Invalid("times", fmt.Sprintf("“%s” bukan jam. Tulis seperti 19:00.", written))
		}
		starts[i] = clock
	}
	slices.SortFunc(starts, time.Time.Compare)
	starts = slices.CompactFunc(starts, time.Time.Equal)

	// The last session of a day has to end before the first one of the next day.
	for i, start := range starts {
		next := starts[0].Add(24 * time.Hour)
		if i+1 < len(starts) {
			next = starts[i+1]
		}
		if start.Add(schedule.length()).After(next) {
			return schedule, apierror.Invalid("times", fmt.Sprintf(
				"Sesi jam %s dan %s bertabrakan, karena satu sesi %d jam.",
				start.Format("15:04"), next.Format("15:04"), schedule.Hours,
			))
		}
	}
	schedule.Times = make([]string, len(starts))
	for i, start := range starts {
		schedule.Times[i] = start.Format("15:04")
	}
	return schedule, nil
}

// ReservationWebsite is what the reservation form on the website says.
type ReservationWebsite struct {
	ReplyTime string `json:"replyTime" maxLength:"100" doc:"When the café answers, which customers read after sending a request"`
}

func (website ReservationWebsite) clean() (ReservationWebsite, error) {
	website.ReplyTime = plainText(website.ReplyTime, false)
	if website.ReplyTime == "" {
		return website, apierror.Invalid("replyTime", "Wajib diisi.")
	}
	return website, nil
}

func getSettings(ctx context.Context, queries *dbgen.Queries) (ReservationSettings, error) {
	row, err := queries.GetReservationSettings(ctx)
	return ReservationSettings{
		Schedule: ReservationSchedule{
			Weekdays:  row.Weekdays,
			Times:     row.Times,
			Hours:     row.SessionHours,
			Notice:    row.NoticeHours,
			DaysAhead: row.DaysAhead,
		},
		Messages: ReservationMessages{
			Confirmed: row.ConfirmedMessage,
			OnTheWay:  row.OnTheWayMessage,
			Declined:  row.DeclinedMessage,
		},
		Website: ReservationWebsite{ReplyTime: row.ReplyTime},
		Price:   ReservationPrice{Fee: row.Fee},
	}, err
}

// editSchedule leaves the reservations that were made before as they are.
func (s *Service) editSchedule(ctx context.Context, by auth.User, schedule ReservationSchedule) error {
	schedule, err := schedule.clean()
	if err != nil {
		return err
	}
	return s.changeSettings(ctx, by, func(queries *dbgen.Queries) error {
		return queries.EditReservationSchedule(ctx, dbgen.EditReservationScheduleParams{
			Weekdays:     schedule.Weekdays,
			Times:        schedule.Times,
			SessionHours: schedule.Hours,
			NoticeHours:  schedule.Notice,
			DaysAhead:    schedule.DaysAhead,
		})
	})
}

func (s *Service) editMessages(ctx context.Context, by auth.User, messages ReservationMessages) error {
	messages, err := messages.clean()
	if err != nil {
		return err
	}
	return s.changeSettings(ctx, by, func(queries *dbgen.Queries) error {
		return queries.EditReservationMessages(ctx, dbgen.EditReservationMessagesParams{
			ConfirmedMessage: messages.Confirmed,
			OnTheWayMessage:  messages.OnTheWay,
			DeclinedMessage:  messages.Declined,
		})
	})
}

func (s *Service) editWebsite(ctx context.Context, by auth.User, website ReservationWebsite) error {
	website, err := website.clean()
	if err != nil {
		return err
	}
	return s.changeSettings(ctx, by, func(queries *dbgen.Queries) error {
		return queries.EditReservationWebsite(ctx, website.ReplyTime)
	})
}

func (s *Service) editPrice(ctx context.Context, by auth.User, price ReservationPrice) error {
	return s.changeSettings(ctx, by, func(queries *dbgen.Queries) error {
		return queries.EditReservationFee(ctx, price.Fee)
	})
}

// changeSettings runs a transaction, and records what is different after it.
func (s *Service) changeSettings(ctx context.Context, by auth.User, run func(*dbgen.Queries) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		before, err := queries.LockReservationSettings(ctx)
		if err != nil {
			return err
		}
		if err := run(queries); err != nil {
			return err
		}
		after, err := queries.GetReservationSettings(ctx)
		if err != nil {
			return err
		}

		changes := changelog.Changed(map[string]changelog.Change{
			"weekdays":         {From: before.Weekdays, To: after.Weekdays},
			"times":            {From: before.Times, To: after.Times},
			"hours":            {From: before.SessionHours, To: after.SessionHours},
			"notice":           {From: before.NoticeHours, To: after.NoticeHours},
			"daysAhead":        {From: before.DaysAhead, To: after.DaysAhead},
			"confirmedMessage": {From: before.ConfirmedMessage, To: after.ConfirmedMessage},
			"onTheWayMessage":  {From: before.OnTheWayMessage, To: after.OnTheWayMessage},
			"declinedMessage":  {From: before.DeclinedMessage, To: after.DeclinedMessage},
			"replyTime":        {From: before.ReplyTime, To: after.ReplyTime},
			"fee":              {From: before.Fee, To: after.Fee},
		})
		if len(changes) == 0 {
			return nil
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "reservation_settings.edited",
			SubjectID:  int64(after.ID),
			Details:    map[string]any{"changes": changes},
		})
	})
}
