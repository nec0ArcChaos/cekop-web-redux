package reservations

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var errNoClosing = apierror.New(http.StatusNotFound, "Hari tutup ini sudah dihapus.")

// Closing is a day on which the café is closed, or several in a row.
type Closing struct {
	ID     int64    `json:"id"`
	From   string   `json:"from" format:"date"`
	To     string   `json:"to" format:"date" doc:"The last day, which can be the same one"`
	Reason string   `json:"reason" doc:"Only for the staff. Empty if nobody wrote it down"`
	Booked []string `json:"booked" doc:"Dates on which a customer is still expected"`
}

func (c Closing) covers(date string) bool { return c.From <= date && date <= c.To }

// ClosingInput is what someone fills in to close the café.
type ClosingInput struct {
	From   string `json:"from" format:"date"`
	To     string `json:"to" format:"date"`
	Reason string `json:"reason" maxLength:"100"`
}

func findClosings(ctx context.Context, queries *dbgen.Queries, filter dbgen.ListClosingsParams) ([]Closing, error) {
	rows, err := queries.ListClosings(ctx, filter)
	if err != nil {
		return nil, err
	}
	closings := make([]Closing, len(rows))
	for i, row := range rows {
		closings[i] = Closing{
			ID:     row.ID,
			From:   wib.Date(row.FirstDay),
			To:     wib.Date(row.LastDay),
			Reason: row.Reason,
			Booked: []string{},
		}
	}
	return closings, nil
}

// closings returns the ones that are not over yet. Reservations that were made
// before are not cancelled by themselves, so it also says on which dates there
// still are any.
func (s *Service) closings(ctx context.Context) ([]Closing, error) {
	today := wib.Midnight(time.Now())
	closings, err := findClosings(ctx, s.queries, dbgen.ListClosingsParams{FromDay: today})
	if err != nil {
		return nil, err
	}
	reservations, err := find(ctx, s.queries, dbgen.FindReservationsParams{From: &today})
	if err != nil {
		return nil, err
	}
	for i, closing := range closings {
		for _, reservation := range reservations {
			if reservation.Editable && closing.covers(reservation.Date) {
				closing.Booked = append(closing.Booked, reservation.Date)
			}
		}
		closings[i].Booked = slices.Compact(closing.Booked)
	}
	return closings, nil
}

func (s *Service) addClosing(ctx context.Context, by auth.User, input ClosingInput) error {
	input.Reason = strings.TrimSpace(input.Reason)
	if err := checkDate("from", input.From); err != nil {
		return err
	}
	if err := checkDate("to", input.To); err != nil {
		return err
	}
	if input.To < input.From {
		return apierror.Invalid("to", "Pilih tanggal yang sama atau sesudahnya.")
	}
	first, err := wib.At(input.From, "00:00")
	if err != nil {
		return err
	}
	last, err := wib.At(input.To, "00:00")
	if err != nil {
		return err
	}

	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.AddClosing(ctx, dbgen.AddClosingParams{FirstDay: first, LastDay: last, Reason: input.Reason})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "closing.added",
			SubjectID:  id,
			Details:    input,
		})
	})
}

func (s *Service) deleteClosing(ctx context.Context, by auth.User, id int64) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		deleted, err := queries.DeleteClosing(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNoClosing
		}
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "closing.deleted",
			SubjectID:  id,
			Details: ClosingInput{
				From:   wib.Date(deleted.FirstDay),
				To:     wib.Date(deleted.LastDay),
				Reason: deleted.Reason,
			},
		})
	})
}
