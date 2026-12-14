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
}

type ReservationSchedule struct {
	Times  []string `json:"times" doc:"When customers can come, in WIB. Can be written as 13:00 or 13.00, in any order"`
	Places int32    `json:"places" minimum:"1" maximum:"50" doc:"How many reservations a day can have"`
}

// clean returns the schedule as it will be saved.
func (schedule ReservationSchedule) clean() (ReservationSchedule, error) {
	if len(schedule.Times) == 0 {
		return schedule, apierror.Invalid("times", "Wajib diisi.")
	}
	times := make([]string, len(schedule.Times))
	for i, written := range schedule.Times {
		clock, err := time.Parse("15:04", strings.Replace(written, ".", ":", 1))
		if err != nil {
			return schedule, apierror.Invalid("times", fmt.Sprintf("“%s” bukan jam. Tulis seperti 13:00.", written))
		}
		times[i] = clock.Format("15:04")
	}
	slices.Sort(times)
	schedule.Times = slices.Compact(times)
	return schedule, nil
}

func getSettings(ctx context.Context, queries *dbgen.Queries) (ReservationSettings, error) {
	row, err := queries.GetReservationSettings(ctx)
	return ReservationSettings{
		Schedule: ReservationSchedule{Times: row.Times, Places: row.Places},
		Messages: ReservationMessages{
			Visit:    row.VisitMessage,
			Delivery: row.DeliveryMessage,
			OnTheWay: row.OnTheWayMessage,
			Declined: row.DeclinedMessage,
		},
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
			Times:  schedule.Times,
			Places: schedule.Places,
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
			VisitMessage:    messages.Visit,
			DeliveryMessage: messages.Delivery,
			OnTheWayMessage: messages.OnTheWay,
			DeclinedMessage: messages.Declined,
		})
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
			"times":           {From: before.Times, To: after.Times},
			"places":          {From: before.Places, To: after.Places},
			"visitMessage":    {From: before.VisitMessage, To: after.VisitMessage},
			"deliveryMessage": {From: before.DeliveryMessage, To: after.DeliveryMessage},
			"onTheWayMessage": {From: before.OnTheWayMessage, To: after.OnTheWayMessage},
			"declinedMessage": {From: before.DeclinedMessage, To: after.DeclinedMessage},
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
