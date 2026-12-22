package expenses

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errNoCategory   = apierror.New(http.StatusNotFound, "Kategori ini tidak ditemukan.")
	errCategoryUsed = apierror.New(http.StatusConflict, "Kategori ini sudah dipakai, jadi tidak bisa dihapus. Ganti namanya saja kalau perlu.")
)

type ExpenseCategory struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	Used int64  `json:"used" doc:"How many expenses have it, also cancelled ones. Only a category that is not used can be deleted"`
}

type ExpenseCategoryInput struct {
	Name string `json:"name" maxLength:"50"`
}

func (s *Service) categories(ctx context.Context) ([]ExpenseCategory, error) {
	rows, err := s.queries.ListExpenseCategories(ctx)
	if err != nil {
		return nil, err
	}
	categories := make([]ExpenseCategory, len(rows))
	for i, row := range rows {
		categories[i] = ExpenseCategory(row)
	}
	return categories, nil
}

func (s *Service) addCategory(ctx context.Context, by auth.User, input ExpenseCategoryInput) (ExpenseCategory, error) {
	var added ExpenseCategory
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockExpenseCategories(ctx); err != nil {
			return err
		}
		name, err := checkCategoryName(ctx, queries, 0, input.Name)
		if err != nil {
			return err
		}
		id, err := queries.AddExpenseCategory(ctx, name)
		if err != nil {
			return err
		}
		added = ExpenseCategory{ID: id, Name: name}
		return logCategory(ctx, queries, by, "expense_category.added", id, map[string]any{"name": name})
	})
	return added, err
}

func (s *Service) renameCategory(ctx context.Context, by auth.User, id int64, input ExpenseCategoryInput) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockExpenseCategories(ctx); err != nil {
			return err
		}
		before, err := getCategory(ctx, queries, id)
		if err != nil {
			return err
		}
		name, err := checkCategoryName(ctx, queries, id, input.Name)
		if err != nil || name == before.Name {
			return err
		}
		if err := queries.RenameExpenseCategory(ctx, dbgen.RenameExpenseCategoryParams{ID: id, Name: name}); err != nil {
			return err
		}
		return logCategory(ctx, queries, by, "expense_category.renamed", id, map[string]any{"from": before.Name, "to": name})
	})
}

// deleteCategory is for one that was added by mistake. A category that has
// expenses stays, because they would lose what they were for.
func (s *Service) deleteCategory(ctx context.Context, by auth.User, id int64) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockExpenseCategories(ctx); err != nil {
			return err
		}
		before, err := getCategory(ctx, queries, id)
		if err != nil {
			return err
		}
		if before.Used {
			return errCategoryUsed
		}
		deleted, err := queries.DeleteExpenseCategory(ctx, id)
		if err != nil {
			return err
		}
		if deleted == 0 {
			return errCategoryUsed
		}
		return logCategory(ctx, queries, by, "expense_category.deleted", id, map[string]any{"name": before.Name})
	})
}

func getCategory(ctx context.Context, queries *dbgen.Queries, id int64) (dbgen.GetExpenseCategoryRow, error) {
	category, err := queries.GetExpenseCategory(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return category, errNoCategory
	}
	return category, err
}

// checkCategoryName returns the name as it will be saved. Names differ in more
// than upper and lower case, or nobody knows which one is meant.
func checkCategoryName(ctx context.Context, queries *dbgen.Queries, id int64, written string) (string, error) {
	name := oneLine(written)
	if name == "" {
		return name, apierror.Invalid("name", "Wajib diisi.")
	}
	_, err := queries.FindExpenseCategory(ctx, dbgen.FindExpenseCategoryParams{ID: id, Name: name})
	if errors.Is(err, pgx.ErrNoRows) {
		return name, nil
	}
	if err != nil {
		return name, err
	}
	return name, apierror.Invalid("name", "Sudah ada kategori dengan nama ini.")
}

func logCategory(ctx context.Context, queries *dbgen.Queries, by auth.User, action string, id int64, details map[string]any) error {
	return changelog.Add(ctx, queries, changelog.Entry{EmployeeID: by.ID, Action: action, SubjectID: id, Details: details})
}
