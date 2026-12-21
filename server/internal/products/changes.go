package products

import (
	"cmp"
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

func (s *Service) add(ctx context.Context, by auth.User, input ProductInput) error {
	input, err := input.clean()
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		_, err := addProduct(ctx, s.queries.WithTx(tx), by, input)
		return err
	})
}

// addProduct saves a product that is already clean, and returns its id.
func addProduct(ctx context.Context, queries *dbgen.Queries, by auth.User, input ProductInput) (int64, error) {
	category, err := keepCategory(ctx, queries, input.CategoryID)
	if err != nil {
		return 0, err
	}
	id, err := queries.AddProduct(ctx, dbgen.AddProductParams{CategoryID: input.CategoryID, Name: input.Name})
	if err != nil {
		return 0, nameTaken(err)
	}
	if _, err := saveVariants(ctx, queries, by, id, nil, input.Variants); err != nil {
		return 0, err
	}

	variants := make([]map[string]any, len(input.Variants))
	for i, variant := range input.Variants {
		variants[i] = map[string]any{"name": variant.Name, "price": variant.Price}
	}
	return id, changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "product.added",
		SubjectID:  id,
		Details:    map[string]any{"name": input.Name, "category": category, "variants": variants},
	})
}

func (s *Service) edit(ctx context.Context, by auth.User, id int64, edit ProductEdit) error {
	input, err := edit.clean()
	if err != nil {
		return err
	}
	return s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockProductRow) error {
		if before.Version != edit.Version {
			return errChanged
		}
		return editProduct(ctx, queries, by, id, before, input)
	})
}

// editProduct saves a product that is already clean. Before is how it was.
func editProduct(ctx context.Context, queries *dbgen.Queries, by auth.User, id int64, before dbgen.LockProductRow, input ProductInput) error {
	category, err := keepCategory(ctx, queries, input.CategoryID)
	if err != nil {
		return err
	}
	err = queries.EditProduct(ctx, dbgen.EditProductParams{ID: id, CategoryID: input.CategoryID, Name: input.Name})
	if err != nil {
		return nameTaken(err)
	}
	variants, err := queries.ListVariants(ctx, &id)
	if err != nil {
		return err
	}
	prices, err := saveVariants(ctx, queries, by, id, variants, input.Variants)
	if err != nil {
		return err
	}

	from, to := []string{}, []string{}
	for _, variant := range variants {
		from = append(from, variant.Name)
	}
	for _, variant := range input.Variants {
		to = append(to, variant.Name)
	}
	changes := changelog.Changed(map[string]changelog.Change{
		"name":     {From: before.Name, To: input.Name},
		"category": {From: before.Category, To: category},
		"variants": {From: from, To: to},
	})
	if len(changes) > 0 {
		err := changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "product.edited",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "changes": changes},
		})
		if err != nil {
			return err
		}
	}
	for _, price := range prices {
		err := changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "product.price_changed",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "variant": price.variant, "from": price.from, "to": price.to},
		})
		if err != nil {
			return err
		}
	}
	return nil
}

type priceChange struct {
	variant  string
	from, to int64
}

// saveVariants makes the variants of a product the same as what someone filled
// in. Before has the ones that are there now. It returns the prices that are
// different after it.
func saveVariants(ctx context.Context, queries *dbgen.Queries, by auth.User, productID int64, before []dbgen.ProductVariant, input []VariantInput) ([]priceChange, error) {
	left := map[int64]dbgen.ProductVariant{}
	for _, variant := range before {
		left[variant.ID] = variant
	}

	var changes []priceChange
	for _, variant := range input {
		old, found := left[variant.ID]
		if variant.ID != 0 && !found {
			return nil, errChanged
		}
		delete(left, variant.ID)

		price := cmp.Or(variant.Price, old.Price)
		if price != old.Price {
			if !by.May(auth.ManagePrices) {
				return nil, errMayNotSetPrices
			}
			changes = append(changes, priceChange{variant: variant.Name, from: old.Price, to: price})
		}

		var err error
		if found {
			err = queries.EditVariant(ctx, dbgen.EditVariantParams{ID: variant.ID, Name: variant.Name, Price: price})
		} else {
			err = queries.AddVariant(ctx, dbgen.AddVariantParams{ProductID: productID, Name: variant.Name, Price: price})
		}
		if err != nil {
			return nil, err
		}
	}
	for id := range left {
		if err := queries.RemoveVariant(ctx, id); err != nil {
			return nil, err
		}
	}
	return changes, nil
}

// setActive takes a product off the menu, or puts it back.
func (s *Service) setActive(ctx context.Context, by auth.User, id int64, active bool) error {
	return s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockProductRow) error {
		return switchProduct(ctx, queries, by, id, before, active)
	})
}

func switchProduct(ctx context.Context, queries *dbgen.Queries, by auth.User, id int64, before dbgen.LockProductRow, active bool) error {
	if before.Active == active {
		return nil
	}
	err := queries.SetProductActive(ctx, dbgen.SetProductActiveParams{ID: id, Active: active})
	if err != nil {
		return err
	}
	action := "product.switched_on"
	if !active {
		action = "product.switched_off"
	}
	return changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     action,
		SubjectID:  id,
		Details:    map[string]any{"name": before.Name},
	})
}

func (s *Service) setSoldOut(ctx context.Context, by auth.User, variantID int64, soldOut bool) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		variant, err := queries.LockVariant(ctx, variantID)
		if errors.Is(err, pgx.ErrNoRows) {
			return errVariantNotFound
		}
		if err != nil {
			return err
		}
		if variant.SoldOut == soldOut {
			return nil
		}
		err = queries.SetVariantSoldOut(ctx, dbgen.SetVariantSoldOutParams{ID: variantID, SoldOut: soldOut})
		if err != nil {
			return err
		}
		action := "product.available"
		if soldOut {
			action = "product.sold_out"
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     action,
			SubjectID:  variant.ProductID,
			Details:    map[string]any{"name": variant.Product, "variant": variant.Name},
		})
	})
}

// change runs a transaction that gets the product as it was before. Nobody else
// can change the product until it is done.
func (s *Service) change(ctx context.Context, id int64, run func(*dbgen.Queries, dbgen.LockProductRow) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		before, err := queries.LockProduct(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		return run(queries, before)
	})
}

// nameTaken explains the one mistake that only the database can notice.
func nameTaken(err error) error {
	if problem, ok := errors.AsType[*pgconn.PgError](err); ok && problem.ConstraintName == "products_name_idx" {
		return apierror.Invalid("name", "Sudah ada produk dengan nama ini. Cek juga yang tidak dijual lagi.")
	}
	return err
}
