package orders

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

var (
	errNotFound     = apierror.New(http.StatusNotFound, "Pesanan ini tidak ada di server.")
	errMayNotCancel = apierror.New(http.StatusForbidden, "Yang membatalkan pesanan ini tidak punya akses untuk itu.")
	errEarlierDay   = apierror.New(http.StatusForbidden, "Pesanan dari hari sebelumnya cuma bisa dibatalkan di back office, oleh yang punya akses Laporan penjualan.")
)

// CancellationInput says that an order no longer counts. The POS can send it
// later, when someone else is logged in there.
type CancellationInput struct {
	Reason string    `json:"reason" maxLength:"200"`
	By     int64     `json:"by,omitempty" doc:"ID of the employee who cancelled it. Missing if that is who sends it"`
	At     time.Time `json:"at,omitempty,omitzero" doc:"Missing if it is now"`
}

// cancel keeps the order for the record. One that is cancelled already stays as
// it is.
func (s *Service) cancel(ctx context.Context, sender auth.User, uuid string, input CancellationInput) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return apierror.Invalid("reason", "Wajib diisi.")
	}
	if input.By == 0 {
		input.By = sender.ID
	}
	// The clock of a tablet can be ahead.
	if now := time.Now(); input.At.IsZero() || input.At.After(now) {
		input.At = now
	}

	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		order, err := queries.LockOrder(ctx, uuid)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if order.CancelledAt != nil {
			return nil
		}
		if err := checkCancellation(ctx, queries, sender, order, input); err != nil {
			return err
		}

		err = queries.CancelOrder(ctx, dbgen.CancelOrderParams{
			ID:          order.ID,
			CancelledBy: input.By,
			CancelledAt: input.At,
			Reason:      reason,
		})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: input.By,
			Action:     "order.cancelled",
			SubjectID:  order.ID,
			Details:    map[string]any{"total": order.Total, "reason": reason, "sentBy": sender.ID},
		})
	})
}

// checkCancellation lets everyone who takes orders cancel them on the same day.
// An earlier day has been counted, so that is only for whoever sees the reports.
func checkCancellation(ctx context.Context, queries *dbgen.Queries, sender auth.User, order dbgen.Order, input CancellationInput) error {
	if input.By == sender.ID && sender.May(auth.SeeSalesReports) {
		return nil
	}
	if DayOf(input.At) != wib.Date(order.Day) {
		return errEarlierDay
	}
	granted, err := RightsOf(ctx, queries, input.By, "by")
	if err != nil {
		return err
	}
	if !slices.Contains(granted, auth.TakeOrders) {
		return errMayNotCancel
	}
	return nil
}

// RightsOf returns what an employee may do, who can be someone else than the one
// who is logged in.
func RightsOf(ctx context.Context, queries *dbgen.Queries, employeeID int64, field string) ([]auth.Permission, error) {
	rights, err := queries.GetRights(ctx, employeeID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apierror.Invalid(field, "Karyawan ini tidak dikenal.")
	}
	if err != nil {
		return nil, err
	}
	return auth.Granted(rights.IsOwner, rights.Permissions), nil
}
