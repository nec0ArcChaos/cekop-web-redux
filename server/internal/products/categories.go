package products

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errCategoryNotFound = apierror.New(http.StatusNotFound, "Kategori ini tidak ditemukan.")
	errCategoryInUse    = apierror.New(http.StatusConflict, "Masih ada produk di kategori ini. Pindahkan dulu ke kategori lain.")
)

type CategoryInput struct {
	Name string `json:"name" maxLength:"50"`
}

// clean returns the input as it will be saved.
func (in CategoryInput) clean() (CategoryInput, error) {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return in, apierror.Invalid("name", "Wajib diisi.")
	}
	return in, nil
}

func (s *Service) addCategory(ctx context.Context, by auth.User, input CategoryInput) error {
	input, err := input.clean()
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.AddCategory(ctx, input.Name)
		if err != nil {
			return explainCategory(err)
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "category.added",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name},
		})
	})
}

func (s *Service) editCategory(ctx context.Context, by auth.User, id int64, input CategoryInput) error {
	input, err := input.clean()
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		before, err := queries.LockCategory(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errCategoryNotFound
		}
		if err != nil {
			return err
		}
		if err := queries.EditCategory(ctx, dbgen.EditCategoryParams{ID: id, Name: input.Name}); err != nil {
			return explainCategory(err)
		}

		changes := changelog.Changed(map[string]changelog.Change{
			"name": {From: before, To: input.Name},
		})
		if len(changes) == 0 {
			return nil
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "category.edited",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "changes": changes},
		})
	})
}

func (s *Service) deleteCategory(ctx context.Context, by auth.User, id int64) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		name, err := queries.DeleteCategory(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errCategoryNotFound
		}
		if err != nil {
			return explainCategory(err)
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "category.deleted",
			SubjectID:  id,
			Details:    map[string]any{"name": name},
		})
	})
}

// keepCategory returns the name of the category that someone chose, and keeps
// it from being deleted meanwhile.
func keepCategory(ctx context.Context, queries *dbgen.Queries, id int64) (string, error) {
	name, err := queries.KeepCategory(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", errWrongCategory
	}
	return name, err
}

// explainCategory describes the mistakes that only the database can notice.
func explainCategory(err error) error {
	if problem, ok := errors.AsType[*pgconn.PgError](err); ok {
		switch problem.ConstraintName {
		case "categories_name_idx":
			return apierror.Invalid("name", "Nama ini sudah dipakai.")
		case "products_category_id_fkey":
			return errCategoryInUse
		}
	}
	return err
}
