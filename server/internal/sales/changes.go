package sales

import (
	"context"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errChanged  = apierror.New(http.StatusConflict, "Penjualan di tanggal ini baru saja diubah orang lain. Buka lagi halamannya, lalu ulangi.")
	errNotThere = apierror.New(http.StatusNotFound, "Belum ada penjualan di tanggal ini.")
)

type SalesCancellation struct {
	Version int32  `json:"version" doc:"Of the day as the user saw it"`
	Reason  string `json:"reason" maxLength:"200"`
}

// cancel makes a day empty again, for example if a file of another day was
// imported by mistake. What was there is only kept for the record.
func (s *Service) cancel(ctx context.Context, by auth.User, date string, input SalesCancellation) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return apierror.Invalid("reason", "Wajib diisi.")
	}
	return s.change(ctx, by, date, input.Version, func(queries *dbgen.Queries, before DaySales) error {
		if before.Sale == nil {
			return errNotThere
		}
		err := queries.CancelSale(ctx, dbgen.CancelSaleParams{ID: before.Sale.ID, CancelledBy: by.ID, Reason: reason})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "sales.cancelled",
			SubjectID:  before.Sale.ID,
			Details: map[string]any{
				"date":     before.Date,
				"quantity": before.Sale.Quantity,
				"total":    before.Sale.Total,
				"reason":   reason,
			},
		})
	})
}

// change runs a transaction that gets the day as it was before. Nobody else can
// change that day until it is done.
func (s *Service) change(ctx context.Context, by auth.User, date string, version int32, run func(*dbgen.Queries, DaySales) error) error {
	if err := checkDay(by, date); err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockSalesDay(ctx, date); err != nil {
			return err
		}
		before, err := getDay(ctx, queries, date)
		if err != nil {
			return err
		}
		if before.Version != version {
			return errChanged
		}
		return run(queries, before)
	})
}
