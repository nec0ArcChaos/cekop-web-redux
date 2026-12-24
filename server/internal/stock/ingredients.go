package stock

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errIngredientNotFound = apierror.New(http.StatusNotFound, "Bahan ini tidak ditemukan.")
	errIngredientChanged  = apierror.New(http.StatusConflict, "Bahan ini baru saja diubah orang lain. Buka lagi halamannya, lalu ulangi.")
)

// Ingredient is something the café buys and keeps in stock.
type Ingredient struct {
	ID       int64       `json:"id"`
	Version  int32       `json:"version" doc:"Goes up with every edit. Send it along to make the next one"`
	Name     string      `json:"name"`
	Unit     StockUnit   `json:"unit" doc:"g, ml or pcs"`
	PackSize *float64    `json:"packSize,omitempty" doc:"What one pack holds, in the unit. Missing if it is not bought in packs"`
	Minimum  float64     `json:"minimum" doc:"Below this, the stock is running low. 0 never warns"`
	Active   bool        `json:"active" doc:"Whether it can still be chosen for a recipe"`
	UsedIn   []BatchName `json:"usedIn" doc:"The batches that are still made whose recipe has it"`
}

type IngredientInput struct {
	Name     string    `json:"name" maxLength:"100"`
	Unit     StockUnit `json:"unit" doc:"g, ml or pcs"`
	PackSize *float64  `json:"packSize,omitempty" exclusiveMinimum:"0" maximum:"10000000" doc:"Leave it out if it is not bought in packs"`
	Minimum  float64   `json:"minimum,omitempty" minimum:"0" maximum:"10000000"`
}

// IngredientEdit has the version that was on the user's screen.
type IngredientEdit struct {
	Version int32 `json:"version"`
	IngredientInput
}

// clean returns the input as it will be saved.
func (in IngredientInput) clean() (IngredientInput, error) {
	in.Name = oneLine(in.Name)
	if in.Name == "" {
		return in, apierror.Invalid("name", "Wajib diisi.")
	}
	if in.Unit == Portion {
		return in, apierror.Invalid("unit", "Bahan dihitung dalam gram, ml, atau pcs.")
	}
	if in.PackSize != nil {
		size := round(*in.PackSize)
		if size <= 0 {
			return in, apierror.Invalid("packSize", "Harus lebih dari 0.")
		}
		in.PackSize = &size
	}
	in.Minimum = round(in.Minimum)
	return in, nil
}

func (s *Service) ingredients(ctx context.Context) ([]Ingredient, error) {
	c, err := loadCatalog(ctx, s.queries)
	if err != nil {
		return nil, err
	}
	list := make([]Ingredient, len(c.ingredients))
	for i, row := range c.ingredients {
		list[i] = c.describeIngredient(row)
	}
	return list, nil
}

func (c catalog) describeIngredient(row dbgen.Ingredient) Ingredient {
	return Ingredient{
		ID:       row.ID,
		Version:  row.Version,
		Name:     row.Name,
		Unit:     StockUnit(row.Unit),
		PackSize: row.PackSize,
		Minimum:  row.Minimum,
		Active:   row.Active,
		UsedIn: c.usedIn(func(line dbgen.BatchLine) bool {
			return line.IngredientID != nil && *line.IngredientID == row.ID
		}),
	}
}

func getIngredient(ctx context.Context, queries *dbgen.Queries, id int64) (Ingredient, error) {
	c, err := loadCatalog(ctx, queries)
	if err != nil {
		return Ingredient{}, err
	}
	row, found := c.ingredient[id]
	if !found {
		return Ingredient{}, errIngredientNotFound
	}
	return c.describeIngredient(row), nil
}

func (s *Service) addIngredient(ctx context.Context, by auth.User, input IngredientInput) (Ingredient, error) {
	input, err := input.clean()
	if err != nil {
		return Ingredient{}, err
	}
	var added Ingredient
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.AddIngredient(ctx, dbgen.AddIngredientParams{
			Name:     input.Name,
			Unit:     string(input.Unit),
			PackSize: input.PackSize,
			Minimum:  input.Minimum,
		})
		if err != nil {
			return ingredientNameTaken(err)
		}
		err = changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "ingredient.added",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "unit": input.Unit},
		})
		if err != nil {
			return err
		}
		added, err = getIngredient(ctx, queries, id)
		return err
	})
	return added, err
}

func (s *Service) editIngredient(ctx context.Context, by auth.User, id int64, edit IngredientEdit) (Ingredient, error) {
	input, err := edit.clean()
	if err != nil {
		return Ingredient{}, err
	}
	var edited Ingredient
	err = s.changeIngredient(ctx, id, func(queries *dbgen.Queries, before dbgen.Ingredient) error {
		if before.Version != edit.Version {
			return errIngredientChanged
		}
		err := queries.EditIngredient(ctx, dbgen.EditIngredientParams{
			ID:       id,
			Name:     input.Name,
			Unit:     string(input.Unit),
			PackSize: input.PackSize,
			Minimum:  input.Minimum,
		})
		if err != nil {
			return ingredientNameTaken(err)
		}
		changes := changelog.Changed(map[string]changelog.Change{
			"name":     {From: before.Name, To: input.Name},
			"unit":     {From: before.Unit, To: string(input.Unit)},
			"packSize": {From: valueOf(before.PackSize), To: valueOf(input.PackSize)},
			"minimum":  {From: before.Minimum, To: input.Minimum},
		})
		if len(changes) > 0 {
			err := changelog.Add(ctx, queries, changelog.Entry{
				EmployeeID: by.ID,
				Action:     "ingredient.edited",
				SubjectID:  id,
				Details:    map[string]any{"name": input.Name, "changes": changes},
			})
			if err != nil {
				return err
			}
		}
		edited, err = getIngredient(ctx, queries, id)
		return err
	})
	return edited, err
}

// setIngredientActive stops offering an ingredient for recipes, or offers it
// again. Recipes that have it keep it, and its stock stays.
func (s *Service) setIngredientActive(ctx context.Context, by auth.User, id int64, active bool) error {
	return s.changeIngredient(ctx, id, func(queries *dbgen.Queries, before dbgen.Ingredient) error {
		if before.Active == active {
			return nil
		}
		err := queries.SetIngredientActive(ctx, dbgen.SetIngredientActiveParams{ID: id, Active: active})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     switchAction("ingredient", active),
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name},
		})
	})
}

// changeIngredient runs a transaction that gets the ingredient as it was
// before. Nobody else can change it, or a recipe, until it is done: a recipe
// that is saved meanwhile might still pick it after it is switched off.
func (s *Service) changeIngredient(ctx context.Context, id int64, run func(*dbgen.Queries, dbgen.Ingredient) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockRecipes(ctx); err != nil {
			return err
		}
		before, err := queries.LockIngredient(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errIngredientNotFound
		}
		if err != nil {
			return err
		}
		return run(queries, before)
	})
}

// ingredientNameTaken explains the one mistake that only the database can
// notice.
func ingredientNameTaken(err error) error {
	if problem, ok := errors.AsType[*pgconn.PgError](err); ok && problem.ConstraintName == "ingredients_name_idx" {
		return apierror.Invalid("name", "Sudah ada bahan dengan nama ini. Cek juga yang tidak dipakai lagi.")
	}
	return err
}

// switchAction is what the change log calls switching something on or off.
func switchAction(kind string, active bool) string {
	if active {
		return kind + ".switched_on"
	}
	return kind + ".switched_off"
}

// valueOf returns the zero value for what is null in the database.
func valueOf[T any](pointer *T) T {
	if pointer == nil {
		return *new(T)
	}
	return *pointer
}
