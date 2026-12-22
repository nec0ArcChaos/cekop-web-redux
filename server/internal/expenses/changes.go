package expenses

import (
	"context"
	"fmt"
	"net/http"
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
	errChanged   = apierror.New(http.StatusConflict, "Pengeluaran ini baru saja diubah orang lain. Cek lagi isinya, lalu ulangi.")
	errCancelled = apierror.New(http.StatusConflict, "Pengeluaran ini sudah dibatalkan.")
)

// firstDate is long before the café opened. An earlier date is a typo.
const firstDate = "2020-01-01"

type ExpenseInput struct {
	Date        string `json:"date" format:"date" doc:"When it was paid. Today at the latest"`
	Unit        Unit   `json:"unit"`
	CategoryID  int64  `json:"categoryId"`
	Description string `json:"description,omitempty" maxLength:"200" doc:"Such as \"Susu 10 liter\". Can be empty"`
	Amount      int64  `json:"amount" minimum:"1" maximum:"10000000000" doc:"In rupiah"`
}

type ExpenseCancellation struct {
	Version int32  `json:"version" doc:"Of the expense as the user saw it"`
	Reason  string `json:"reason" maxLength:"200"`
}

func (s *Service) add(ctx context.Context, by auth.User, input ExpenseInput) (Expense, error) {
	day, err := checkDate("date", input.Date)
	if err != nil {
		return Expense{}, err
	}
	var added Expense
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		category, err := getCategory(ctx, queries, input.CategoryID)
		if err == errNoCategory {
			return apierror.Invalid("categoryId", "Pilih kategorinya.")
		}
		if err != nil {
			return err
		}
		id, err := save(ctx, queries, by, day, input.Unit, category.ID, category.Name, oneLine(input.Description), input.Amount, false)
		if err != nil {
			return err
		}
		added, err = get(ctx, queries, id)
		return err
	})
	return added, err
}

// save adds an expense, and writes down who did.
func save(ctx context.Context, queries *dbgen.Queries, by auth.User, day time.Time, unit Unit, categoryID int64, category, description string, amount int64, imported bool) (int64, error) {
	id, err := queries.AddExpense(ctx, dbgen.AddExpenseParams{
		Day:         day,
		Unit:        string(unit),
		CategoryID:  categoryID,
		Description: description,
		Amount:      amount,
		AddedBy:     by.ID,
	})
	if err != nil {
		return 0, err
	}
	details := map[string]any{"date": day.Format(time.DateOnly), "unit": unit, "category": category, "amount": amount}
	if imported {
		details["imported"] = true
	}
	return id, changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "expense.added",
		SubjectID:  id,
		Details:    details,
	})
}

// cancel is for an expense that was wrong. It is kept for the record, and no
// longer counts.
func (s *Service) cancel(ctx context.Context, by auth.User, id int64, input ExpenseCancellation) (Expense, error) {
	reason := oneLine(input.Reason)
	if reason == "" {
		return Expense{}, apierror.Invalid("reason", "Wajib diisi.")
	}
	var after Expense
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockExpense(ctx, id); err != nil {
			return err
		}
		before, err := get(ctx, queries, id)
		if err != nil {
			return err
		}
		if before.Version != input.Version {
			return errChanged
		}
		if before.Cancelled != nil {
			return errCancelled
		}
		err = queries.CancelExpense(ctx, dbgen.CancelExpenseParams{ID: id, CancelledBy: &by.ID, CancelReason: &reason})
		if err != nil {
			return err
		}
		err = changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "expense.cancelled",
			SubjectID:  id,
			Details: map[string]any{
				"date":     before.Date,
				"category": before.Category,
				"amount":   before.Amount,
				"reason":   reason,
			},
		})
		if err != nil {
			return err
		}
		after, err = get(ctx, queries, id)
		return err
	})
	return after, err
}

// checkDate returns the date if it can be one of an expense.
func checkDate(field, date string) (time.Time, error) {
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		return day, apierror.Invalid(field, "Isi tanggal seperti 2026-12-20.")
	}
	if date > wib.Date(time.Now()) {
		return day, apierror.Invalid(field, "Tanggal ini belum tiba.")
	}
	if date < firstDate {
		return day, apierror.Invalid(field, "Cek lagi tahunnya.")
	}
	return day, nil
}

// key tells expenses apart that are not exactly the same.
func key(date string, unit Unit, category, description string, amount int64) string {
	return fmt.Sprintf("%s|%s|%s|%s|%d", date, unit, strings.ToLower(category), description, amount)
}
