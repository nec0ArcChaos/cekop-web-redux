// Package expenses keeps what the café and the reservations spend. Together
// with the sales and the reservation payments, it shows what is left over.
package expenses

import (
	"context"
	"net/http"
	"strings"
	"time"
	"unicode"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// maxDays keeps a list from asking for years at once.
const maxDays = 366

var (
	errNotFound    = apierror.New(http.StatusNotFound, "Pengeluaran ini tidak ditemukan.")
	errTooManyDays = apierror.New(http.StatusUnprocessableEntity, "Pilih paling lama satu tahun.")
)

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

// Unit is the part of the business that pays an expense.
type Unit string

const (
	Cafe         Unit = "cafe"
	Reservations Unit = "reservations"
)

func (Unit) Schema(huma.Registry) *huma.Schema {
	return &huma.Schema{Type: huma.TypeString, Enum: []any{string(Cafe), string(Reservations)}}
}

type Expense struct {
	ID          int64             `json:"id"`
	Version     int32             `json:"version" doc:"Goes up with every change. Send it along to make the next one"`
	Date        string            `json:"date" format:"date"`
	Unit        Unit              `json:"unit"`
	CategoryID  int64             `json:"categoryId"`
	Category    string            `json:"category"`
	Description string            `json:"description" doc:"Can be empty"`
	Amount      int64             `json:"amount" doc:"In rupiah"`
	AddedBy     string            `json:"addedBy" doc:"Name of the employee who wrote it down"`
	AddedAt     time.Time         `json:"addedAt"`
	Cancelled   *ExpenseCancelled `json:"cancelled,omitempty" doc:"Missing unless it no longer counts"`
}

// ExpenseCancelled says who cancelled an expense, and why.
type ExpenseCancelled struct {
	By     string    `json:"by"`
	At     time.Time `json:"at"`
	Reason string    `json:"reason"`
}

// list returns the expenses from one date to another, the newest first. The
// cancelled ones are there too, so that it is clear what happened to them.
func (s *Service) list(ctx context.Context, from, to string) ([]Expense, error) {
	first, err := time.Parse(time.DateOnly, from)
	if err != nil {
		return nil, apierror.Invalid("from", "Bukan tanggal.")
	}
	last, err := time.Parse(time.DateOnly, to)
	if err != nil {
		return nil, apierror.Invalid("to", "Bukan tanggal.")
	}
	if last.Before(first) || last.After(first.AddDate(0, 0, maxDays-1)) {
		return nil, errTooManyDays
	}
	return find(ctx, s.queries, dbgen.FindExpensesParams{From: &first, To: &last})
}

func get(ctx context.Context, queries *dbgen.Queries, id int64) (Expense, error) {
	found, err := find(ctx, queries, dbgen.FindExpensesParams{ID: &id})
	if err != nil {
		return Expense{}, err
	}
	if len(found) == 0 {
		return Expense{}, errNotFound
	}
	return found[0], nil
}

func find(ctx context.Context, queries *dbgen.Queries, filter dbgen.FindExpensesParams) ([]Expense, error) {
	rows, err := queries.FindExpenses(ctx, filter)
	if err != nil {
		return nil, err
	}
	expenses := make([]Expense, len(rows))
	for i, row := range rows {
		expense := row.Expense
		expenses[i] = Expense{
			ID:          expense.ID,
			Version:     expense.Version,
			Date:        wib.Date(expense.Day),
			Unit:        Unit(expense.Unit),
			CategoryID:  expense.CategoryID,
			Category:    row.Category,
			Description: expense.Description,
			Amount:      expense.Amount,
			AddedBy:     row.AddedByName,
			AddedAt:     expense.AddedAt,
		}
		if expense.CancelledAt != nil {
			expenses[i].Cancelled = &ExpenseCancelled{
				By:     valueOf(row.CancelledByName),
				At:     *expense.CancelledAt,
				Reason: valueOf(expense.CancelReason),
			}
		}
	}
	return expenses, nil
}

// valueOf returns the zero value for what is null in the database.
func valueOf[T any](pointer *T) T {
	if pointer == nil {
		return *new(T)
	}
	return *pointer
}

// oneLine returns typed text as it is saved: on one line, without characters
// that cannot be seen, such as NUL, which PostgreSQL refuses.
func oneLine(text string) string {
	visible := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, text)
	return strings.Join(strings.Fields(visible), " ")
}
