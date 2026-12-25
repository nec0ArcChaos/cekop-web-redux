package stock

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var (
	errMenuItemNotFound  = apierror.New(http.StatusNotFound, "Menu ini tidak ditemukan.")
	errMenuRecipeChanged = apierror.New(http.StatusConflict, "Resep ini baru saja diubah orang lain. Buka lagi halamannya, lalu ulangi.")
)

// MenuRecipe is what one of an item on the menu takes, such as a portion of a
// base, a cup and some ice.
type MenuRecipe struct {
	VariantID int64        `json:"variantId"`
	Version   int32        `json:"version" doc:"Goes up with every edit. 0 while it has no recipe. Send it along to save one"`
	Category  string       `json:"category"`
	Product   string       `json:"product"`
	Variant   string       `json:"variant" doc:"Empty if the product has only one"`
	Price     int64        `json:"price" doc:"What it is sold for now, in rupiah"`
	OnMenu    bool         `json:"onMenu" doc:"False once it is no longer sold. Its recipe stays for what was sold before"`
	Lines     []RecipeLine `json:"lines" doc:"In order. Empty while it has no recipe"`
	Cost      int64        `json:"cost" doc:"What its ingredients cost now, in rupiah, at what each cost on average"`
	Unpriced  []string     `json:"unpriced" doc:"The ingredients it takes that were never bought, which count as Rp0"`
	SavedBy   string       `json:"savedBy,omitempty"`
	SavedAt   *time.Time   `json:"savedAt,omitempty"`
}

// MenuRecipeEdit has the version that was on the user's screen.
type MenuRecipeEdit struct {
	Version int32             `json:"version" doc:"0 for an item that has no recipe yet"`
	Lines   []RecipeLineInput `json:"lines" minItems:"1" maxItems:"50" doc:"What goes into one"`
}

// recipeOf returns the lines of a batch.
func (c catalog) recipeOf(batchID int64) []RecipeLineInput {
	lines := make([]RecipeLineInput, len(c.lines[batchID]))
	for i, line := range c.lines[batchID] {
		lines[i] = RecipeLineInput{IngredientID: valueOf(line.IngredientID), BatchID: valueOf(line.InnerBatchID), Quantity: line.Quantity}
	}
	return lines
}

// expand adds up the ingredients that a recipe takes, for the given number of
// times the recipe. A batch is taken apart: one portion of a batch that makes
// eight takes an eighth of each of its lines.
func (c catalog) expand(lines []RecipeLineInput, times float64, into map[int64]float64) {
	for _, line := range lines {
		if line.IngredientID != 0 {
			into[line.IngredientID] += line.Quantity * times
			continue
		}
		c.expand(c.recipeOf(line.BatchID), times*line.Quantity/c.batch[line.BatchID].Yield, into)
	}
}

// cost returns what a recipe costs at the prices of the levels, and the names of
// the ingredients it takes that have no price yet, by name.
func (c catalog) cost(lines []RecipeLineInput, levels map[int64]level) (int64, []string) {
	takes := map[int64]float64{}
	c.expand(lines, 1, takes)
	total := 0.0
	unpriced := []string{}
	for _, ingredient := range c.ingredients {
		quantity, found := takes[ingredient.ID]
		if !found {
			continue
		}
		if now := levels[ingredient.ID]; now.priced {
			total += quantity * now.average
		} else {
			unpriced = append(unpriced, ingredient.Name)
		}
	}
	return rupiah(total), unpriced
}

// menuRecipes has the lines of every item on the menu that has a recipe.
type menuRecipes map[int64][]RecipeLineInput

func loadMenuRecipes(ctx context.Context, queries *dbgen.Queries) (menuRecipes, error) {
	rows, err := queries.ListMenuRecipeLines(ctx)
	if err != nil {
		return nil, err
	}
	recipes := menuRecipes{}
	for _, row := range rows {
		recipes[row.VariantID] = append(recipes[row.VariantID], RecipeLineInput{
			IngredientID: valueOf(row.IngredientID),
			BatchID:      valueOf(row.BatchID),
			Quantity:     row.Quantity,
		})
	}
	return recipes, nil
}

// levelsToday returns what is left of every ingredient, with what one unit cost
// on average.
func levelsToday(ctx context.Context, queries *dbgen.Queries) (map[int64]level, error) {
	ledger, err := loadLedger(ctx, queries, nil)
	if err != nil {
		return nil, err
	}
	today := wib.Date(time.Now())
	levels := make(map[int64]level, len(ledger))
	for id, steps := range ledger {
		levels[id] = levelOn(steps, today)
	}
	return levels, nil
}

// menu returns what is on the menu, and what is no longer on it but has a
// recipe, in the order of the menu.
func (s *Service) menu(ctx context.Context) ([]MenuRecipe, error) {
	return listMenu(ctx, s.queries, 0)
}

// listMenu returns the whole menu, or only the item whose id is given.
func listMenu(ctx context.Context, queries *dbgen.Queries, only int64) ([]MenuRecipe, error) {
	rows, err := queries.ListMenu(ctx)
	if err != nil {
		return nil, err
	}
	c, err := loadCatalog(ctx, queries)
	if err != nil {
		return nil, err
	}
	recipes, err := loadMenuRecipes(ctx, queries)
	if err != nil {
		return nil, err
	}
	levels, err := levelsToday(ctx, queries)
	if err != nil {
		return nil, err
	}

	list := []MenuRecipe{}
	for _, row := range rows {
		if only != 0 && row.ID != only {
			continue
		}
		item := MenuRecipe{
			VariantID: row.ID,
			Version:   valueOf(row.RecipeVersion),
			Category:  row.Category,
			Product:   row.Product,
			Variant:   row.Name,
			Price:     row.Price,
			OnMenu:    row.OnMenu,
			Lines:     make([]RecipeLine, len(recipes[row.ID])),
			SavedBy:   valueOf(row.SavedByName),
			SavedAt:   row.SavedAt,
		}
		for i, line := range recipes[row.ID] {
			item.Lines[i] = c.line(idOrNil(line.IngredientID), idOrNil(line.BatchID), line.Quantity)
		}
		item.Cost, item.Unpriced = c.cost(recipes[row.ID], levels)
		list = append(list, item)
	}
	return list, nil
}

// saveMenuRecipe gives an item on the menu a recipe, or another one. What was
// sold before keeps what it took, unless that is counted again.
func (s *Service) saveMenuRecipe(ctx context.Context, by auth.User, variantID int64, edit MenuRecipeEdit) (MenuRecipe, error) {
	var saved MenuRecipe
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockRecipes(ctx); err != nil {
			return err
		}
		item, err := queries.FindMenuRecipe(ctx, variantID)
		if errors.Is(err, pgx.ErrNoRows) {
			return errMenuItemNotFound
		}
		if err != nil {
			return err
		}
		if item.Version != edit.Version {
			return errMenuRecipeChanged
		}
		c, err := loadCatalog(ctx, queries)
		if err != nil {
			return err
		}
		recipes, err := loadMenuRecipes(ctx, queries)
		if err != nil {
			return err
		}
		was := recipes[variantID]
		lines, err := c.checkLines(edit.Lines, keptLines(was))
		if err != nil {
			return err
		}

		if err := queries.SaveMenuRecipe(ctx, dbgen.SaveMenuRecipeParams{VariantID: variantID, SavedBy: by.ID}); err != nil {
			return err
		}
		if err := queries.DeleteMenuRecipeLines(ctx, variantID); err != nil {
			return err
		}
		rows := make([]dbgen.AddMenuRecipeLinesParams, len(lines))
		for i, line := range lines {
			rows[i] = dbgen.AddMenuRecipeLinesParams{
				VariantID:    variantID,
				Position:     int16(i),
				IngredientID: idOrNil(line.IngredientID),
				BatchID:      idOrNil(line.BatchID),
				Quantity:     line.Quantity,
			}
		}
		if _, err := queries.AddMenuRecipeLines(ctx, rows); err != nil {
			return err
		}

		if err := logMenuRecipe(ctx, queries, by, variantID, item, c.describe(was), c.describe(lines)); err != nil {
			return err
		}

		list, err := listMenu(ctx, queries, variantID)
		if err != nil {
			return err
		}
		saved = list[0]
		return nil
	})
	return saved, err
}

// logMenuRecipe writes a saved recipe in the change log, unless an edit changed
// nothing.
func logMenuRecipe(ctx context.Context, queries *dbgen.Queries, by auth.User, variantID int64, item dbgen.FindMenuRecipeRow, was, now []string) error {
	if item.Version == 0 {
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "menu_recipe.added",
			SubjectID:  variantID,
			Details:    map[string]any{"name": item.Name, "lines": now},
		})
	}
	changes := changelog.Changed(map[string]changelog.Change{"lines": {From: was, To: now}})
	if len(changes) == 0 {
		return nil
	}
	return changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "menu_recipe.edited",
		SubjectID:  variantID,
		Details:    map[string]any{"name": item.Name, "changes": changes},
	})
}
