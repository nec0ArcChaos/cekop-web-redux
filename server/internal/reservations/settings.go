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

// ReservationWebsite is what the reservation form on the website offers.
type ReservationWebsite struct {
	DaysAhead int32  `json:"daysAhead" minimum:"1" maximum:"60" doc:"How many days customers can choose from, counted from the first one with a time that has not started yet"`
	Delivery  bool   `json:"delivery" doc:"Whether customers can ask for a delivery"`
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
		Schedule: ReservationSchedule{Times: row.Times, Places: row.Places},
		Messages: ReservationMessages{
			Visit:    row.VisitMessage,
			Delivery: row.DeliveryMessage,
			OnTheWay: row.OnTheWayMessage,
			Declined: row.DeclinedMessage,
		},
		Website: ReservationWebsite{
			DaysAhead: row.DaysAhead,
			Delivery:  row.OffersDelivery,
			ReplyTime: row.ReplyTime,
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

func (s *Service) editWebsite(ctx context.Context, by auth.User, website ReservationWebsite) error {
	website, err := website.clean()
	if err != nil {
		return err
	}
	return s.changeSettings(ctx, by, func(queries *dbgen.Queries) error {
		return queries.EditReservationWebsite(ctx, dbgen.EditReservationWebsiteParams{
			DaysAhead:      website.DaysAhead,
			OffersDelivery: website.Delivery,
			ReplyTime:      website.ReplyTime,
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
			"daysAhead":       {From: before.DaysAhead, To: after.DaysAhead},
			"delivery":        {From: before.OffersDelivery, To: after.OffersDelivery},
			"replyTime":       {From: before.ReplyTime, To: after.ReplyTime},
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
