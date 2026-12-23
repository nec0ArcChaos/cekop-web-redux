// Package finance puts together what the café and the reservations earn and
// spend, and what is left over.
package finance

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// maxDays is a year, also when it has a leap day.
const maxDays = 366

var errTooLong = apierror.New(http.StatusUnprocessableEntity, "Pilih paling lama setahun.")

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

// Step is how long each period of an overview is.
type Step string

const (
	Daily   Step = "day"
	Monthly Step = "month"
)

func (Step) Schema(huma.Registry) *huma.Schema {
	return &huma.Schema{Type: huma.TypeString, Enum: []any{string(Daily), string(Monthly)}}
}

// FinanceTotals is what a part of the business earned and spent, in rupiah.
type FinanceTotals struct {
	Income   int64 `json:"income"`
	Expenses int64 `json:"expenses"`
	Profit   int64 `json:"profit" doc:"Income minus expenses. Below 0 for a loss"`
}

func (t *FinanceTotals) add(income, expenses int64) {
	t.Income += income
	t.Expenses += expenses
	t.Profit = t.Income - t.Expenses
}

type Finance struct {
	From             string          `json:"from" format:"date"`
	To               string          `json:"to" format:"date"`
	Cafe             FinanceTotals   `json:"cafe" doc:"Income is what was sold, after discounts"`
	Reservations     FinanceTotals   `json:"reservations" doc:"Income is what was paid, on the day it was paid"`
	Total            FinanceTotals   `json:"total"`
	PaidReservations int64           `json:"paidReservations" doc:"Counted on the day they were paid, not the day they took place"`
	Periods          []FinancePeriod `json:"periods" doc:"Every day or month of the overview, the oldest first"`
	Categories       []ExpenseTotal  `json:"categories" doc:"What was spent on each category, the most first"`
	Missing          []string        `json:"missing" doc:"Days that are over, on which the café was open, whose sales nobody imported. Their income is not counted"`
}

type FinancePeriod struct {
	First            string        `json:"first" format:"date" doc:"The first day, or the first of the month within the overview"`
	Last             string        `json:"last" format:"date"`
	Cafe             FinanceTotals `json:"cafe"`
	Reservations     FinanceTotals `json:"reservations"`
	Total            FinanceTotals `json:"total"`
	PaidReservations int64         `json:"paidReservations"`
	Recorded         int           `json:"recorded" doc:"Days whose sales were imported"`
	Missing          int           `json:"missing" doc:"Days that count as missing, see Finance"`
	Closed           bool          `json:"closed" doc:"Whether the café was closed on all of its days"`
}

type ExpenseTotal struct {
	Category     string `json:"category"`
	Cafe         int64  `json:"cafe"`
	Reservations int64  `json:"reservations"`
	Total        int64  `json:"total"`
}

// overview adds up the days from one date to another, by day or by month.
func (s *Service) overview(ctx context.Context, from, to string, step Step) (Finance, error) {
	first, err := time.Parse(time.DateOnly, from)
	if err != nil {
		return Finance{}, apierror.Invalid("from", "Bukan tanggal.")
	}
	last, err := time.Parse(time.DateOnly, to)
	if err != nil {
		return Finance{}, apierror.Invalid("to", "Bukan tanggal.")
	}
	today := wib.Date(time.Now())
	if to > today {
		return Finance{}, apierror.Invalid("to", "Tanggal ini belum tiba.")
	}
	if last.Before(first) || last.After(first.AddDate(0, 0, maxDays-1)) {
		return Finance{}, errTooLong
	}

	days, err := s.queries.ListFinanceDays(ctx, dbgen.ListFinanceDaysParams{FromDay: first, UntilDay: last})
	if err != nil {
		return Finance{}, err
	}
	categories, err := s.queries.ListExpenseTotals(ctx, dbgen.ListExpenseTotalsParams{FromDay: first, UntilDay: last})
	if err != nil {
		return Finance{}, err
	}
	// Before the first import, nothing is missing: the records start there.
	firstSales := ""
	found, err := s.queries.FindFirstSalesDay(ctx)
	switch {
	case err == nil:
		firstSales = wib.Date(found)
	case !errors.Is(err, pgx.ErrNoRows):
		return Finance{}, err
	}

	finance := Finance{
		From:       from,
		To:         to,
		Periods:    []FinancePeriod{},
		Categories: make([]ExpenseTotal, len(categories)),
		Missing:    []string{},
	}
	for i, row := range categories {
		finance.Categories[i] = ExpenseTotal(row)
	}
	for _, day := range days {
		date := wib.Date(day.Day)
		start := date
		if step == Monthly {
			start = max(date[:len("2026-12")]+"-01", from)
		}
		if len(finance.Periods) == 0 || finance.Periods[len(finance.Periods)-1].First != start {
			finance.Periods = append(finance.Periods, FinancePeriod{First: start, Closed: true})
		}
		period := &finance.Periods[len(finance.Periods)-1]
		period.Last = date
		period.Cafe.add(day.CafeIncome, day.CafeExpenses)
		period.Reservations.add(day.ReservationIncome, day.ReservationExpenses)
		period.Total.add(day.CafeIncome+day.ReservationIncome, day.CafeExpenses+day.ReservationExpenses)
		period.PaidReservations += day.PaidReservations
		period.Closed = period.Closed && day.Closed
		if day.Recorded {
			period.Recorded++
		}
		if firstSales != "" && date >= firstSales && date < today && !day.Recorded && !day.Closed {
			period.Missing++
			finance.Missing = append(finance.Missing, date)
		}

		finance.Cafe.add(day.CafeIncome, day.CafeExpenses)
		finance.Reservations.add(day.ReservationIncome, day.ReservationExpenses)
		finance.Total.add(day.CafeIncome+day.ReservationIncome, day.CafeExpenses+day.ReservationExpenses)
		finance.PaidReservations += day.PaidReservations
	}
	return finance, nil
}
