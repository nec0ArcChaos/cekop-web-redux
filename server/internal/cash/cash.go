// Package cash keeps what staff count in the drawer. What should be in there
// follows from the orders, and packages/ui/src/cash.ts compares the two, because
// the POS also does that without internet.
package cash

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var errMayNotCount = apierror.New(http.StatusForbidden, "Yang menghitung kas ini tidak punya akses untuk itu.")

type Service struct {
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{queries: dbgen.New(db)}
}

// CountInput is what someone counted. The POS can send it later, when someone
// else is logged in there.
type CountInput struct {
	Kind   string    `json:"kind" enum:"opening,closing"`
	Amount int64     `json:"amount" minimum:"0" maximum:"1000000000" doc:"In rupiah"`
	Note   string    `json:"note" maxLength:"200" doc:"Why it differs from what it should be. Can be empty"`
	By     int64     `json:"by" doc:"ID of the employee who counted"`
	At     time.Time `json:"at"`
}

// Count is what was in the drawer at a moment.
type Count struct {
	ID     string    `json:"id" format:"uuid"`
	Kind   string    `json:"kind" enum:"opening,closing" doc:"Opening is before the first sale of the day, also if someone filled it in later"`
	Amount int64     `json:"amount" doc:"In rupiah"`
	Note   string    `json:"note"`
	By     string    `json:"by" doc:"Name of the employee who counted"`
	At     time.Time `json:"at"`
}

// add keeps a count. One that is there already stays as it is.
func (s *Service) add(ctx context.Context, sender auth.User, id string, input CountInput) error {
	granted, err := orders.RightsOf(ctx, s.queries, input.By, "by")
	if err != nil {
		return err
	}
	if !slices.Contains(granted, auth.TakeOrders) {
		return errMayNotCount
	}
	// The clock of a tablet can be ahead.
	if now := time.Now(); input.At.After(now) {
		input.At = now
	}
	day, err := wib.At(orders.DayOf(input.At), "00:00")
	if err != nil {
		return err
	}
	return s.queries.AddCashCount(ctx, dbgen.AddCashCountParams{
		ID:        id,
		Day:       day,
		Kind:      input.Kind,
		Amount:    input.Amount,
		Note:      strings.TrimSpace(input.Note),
		CountedBy: input.By,
		SentBy:    sender.ID,
		CountedAt: input.At,
	})
}

func (s *Service) listToday(ctx context.Context) ([]Count, error) {
	day, err := wib.At(orders.DayOf(time.Now()), "00:00")
	if err != nil {
		return nil, err
	}
	return List(ctx, s.queries, day)
}

// List returns the counts of a day, the latest last.
func List(ctx context.Context, queries *dbgen.Queries, day time.Time) ([]Count, error) {
	rows, err := queries.ListCashCounts(ctx, day)
	if err != nil {
		return nil, err
	}
	counts := make([]Count, len(rows))
	for i, row := range rows {
		counts[i] = Count{
			ID:     row.CashCount.ID,
			Kind:   row.CashCount.Kind,
			Amount: row.CashCount.Amount,
			Note:   row.CashCount.Note,
			By:     row.CountedBy,
			At:     row.CashCount.CountedAt,
		}
	}
	return counts, nil
}
