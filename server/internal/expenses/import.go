package expenses

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

// The expenses file has a row for each expense. The back office reads the file
// and sends the rows here.

type ExpenseRow struct {
	Date        string `json:"date" doc:"Such as 2026-12-20"`
	Unit        Unit   `json:"unit"`
	Category    string `json:"category" maxLength:"50" doc:"A category that does not exist yet is added"`
	Description string `json:"description,omitempty" maxLength:"200"`
	Amount      int64  `json:"amount" minimum:"1" maximum:"10000000000" doc:"In rupiah"`
}

type ExpenseImport struct {
	Rows   []ExpenseRow `json:"rows" minItems:"1" maxItems:"2000"`
	DryRun bool         `json:"dryRun,omitempty" doc:"Only say what would be saved, and save nothing"`
}

// ImportedExpenses says what a file adds. A row that is exactly the same as an
// expense that is already there is skipped, so that a file can be imported
// again without counting anything twice.
type ImportedExpenses struct {
	Added         int      `json:"added" doc:"How many rows are new"`
	Total         int64    `json:"total" doc:"What the new rows add up to, in rupiah"`
	Skipped       []int    `json:"skipped" doc:"The rows that are there already, counted from 0"`
	NewCategories []string `json:"newCategories" doc:"Categories that are added for the file"`
}

// row is a row of the file as it is saved.
type row struct {
	ExpenseRow
	day time.Time
}

func (s *Service) importRows(ctx context.Context, by auth.User, input ExpenseImport) (ImportedExpenses, error) {
	rows, err := cleanRows(input.Rows)
	if err != nil {
		return ImportedExpenses{}, err
	}
	first, last := rows[0].day, rows[0].day
	for _, r := range rows {
		if r.day.Before(first) {
			first = r.day
		}
		if r.day.After(last) {
			last = r.day
		}
	}

	result := ImportedExpenses{Skipped: []int{}, NewCategories: []string{}}
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockExpenseCategories(ctx); err != nil {
			return err
		}
		if err := queries.LockExpenses(ctx); err != nil {
			return err
		}
		categories, err := queries.ListExpenseCategories(ctx)
		if err != nil {
			return err
		}
		// By lower case name, as no two categories differ only in case.
		ids := map[string]int64{}
		names := map[int64]string{}
		for _, category := range categories {
			ids[strings.ToLower(category.Name)] = category.ID
			names[category.ID] = category.Name
		}
		there, err := countExisting(ctx, queries, first, last)
		if err != nil {
			return err
		}

		skip := make([]bool, len(rows))
		for i, r := range rows {
			if _, known := ids[strings.ToLower(r.Category)]; !known {
				ids[strings.ToLower(r.Category)] = 0
				result.NewCategories = append(result.NewCategories, r.Category)
			}
			k := key(r.Date, r.Unit, r.Category, r.Description, r.Amount)
			if there[k] > 0 {
				there[k]--
				skip[i] = true
				result.Skipped = append(result.Skipped, i)
				continue
			}
			result.Added++
			result.Total += r.Amount
		}
		if input.DryRun {
			return nil
		}

		for _, name := range result.NewCategories {
			id, err := queries.AddExpenseCategory(ctx, name)
			if err != nil {
				return err
			}
			ids[strings.ToLower(name)] = id
			names[id] = name
			err = logCategory(ctx, queries, by, "expense_category.added", id, map[string]any{"name": name, "imported": true})
			if err != nil {
				return err
			}
		}
		for i, r := range rows {
			if skip[i] {
				continue
			}
			id := ids[strings.ToLower(r.Category)]
			_, err := save(ctx, queries, by, r.day, r.Unit, id, names[id], r.Description, r.Amount, true)
			if err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return ImportedExpenses{}, err
	}
	return result, nil
}

// cleanRows checks the rows, and returns them as they are saved.
func cleanRows(rows []ExpenseRow) ([]row, error) {
	cleaned := make([]row, len(rows))
	for i, r := range rows {
		field := func(name string) string { return fmt.Sprintf("rows[%d].%s", i, name) }
		day, err := checkDate(field("date"), r.Date)
		if err != nil {
			return nil, err
		}
		r.Category = oneLine(r.Category)
		if r.Category == "" {
			return nil, apierror.Invalid(field("category"), "Wajib diisi.")
		}
		r.Description = oneLine(r.Description)
		cleaned[i] = row{ExpenseRow: r, day: day}
	}
	return cleaned, nil
}

// countExisting counts the expenses from one day to another that still count,
// by key.
func countExisting(ctx context.Context, queries *dbgen.Queries, first, last time.Time) (map[string]int, error) {
	found, err := find(ctx, queries, dbgen.FindExpensesParams{From: &first, To: &last})
	if err != nil {
		return nil, err
	}
	counts := map[string]int{}
	for _, expense := range found {
		if expense.Cancelled == nil {
			counts[key(expense.Date, expense.Unit, expense.Category, expense.Description, expense.Amount)]++
		}
	}
	return counts, nil
}
