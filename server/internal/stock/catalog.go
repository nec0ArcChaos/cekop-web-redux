package stock

import (
	"context"
	"fmt"
	"slices"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

// RecipeLine is one thing that goes into a recipe: an ingredient, or some of a
// batch.
type RecipeLine struct {
	IngredientID int64     `json:"ingredientId,omitempty" doc:"Missing for a batch"`
	BatchID      int64     `json:"batchId,omitempty" doc:"Missing for an ingredient"`
	Name         string    `json:"name"`
	Unit         StockUnit `json:"unit"`
	Active       bool      `json:"active" doc:"Whether it can still be chosen. A recipe that has it already may keep it"`
	Quantity     float64   `json:"quantity" doc:"In the unit"`
}

type RecipeLineInput struct {
	IngredientID int64   `json:"ingredientId,omitempty" doc:"Leave it out for a batch"`
	BatchID      int64   `json:"batchId,omitempty" doc:"Leave it out for an ingredient"`
	Quantity     float64 `json:"quantity" exclusiveMinimum:"0" maximum:"10000000" doc:"In the unit of what goes in. Has at most three decimals"`
}

// BatchName points to a batch.
type BatchName struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

// catalog is everything that recipes can use, loaded at once. A café has tens
// of ingredients and batches, so that is quick.
type catalog struct {
	ingredients []dbgen.Ingredient // by name
	batches     []dbgen.Batch      // by name
	ingredient  map[int64]dbgen.Ingredient
	batch       map[int64]dbgen.Batch
	lines       map[int64][]dbgen.BatchLine // the recipe of each batch, in order
}

func loadCatalog(ctx context.Context, queries *dbgen.Queries) (catalog, error) {
	ingredients, err := queries.ListIngredients(ctx)
	if err != nil {
		return catalog{}, err
	}
	batches, err := queries.ListBatches(ctx)
	if err != nil {
		return catalog{}, err
	}
	lines, err := queries.ListBatchLines(ctx)
	if err != nil {
		return catalog{}, err
	}
	return newCatalog(ingredients, batches, lines), nil
}

func newCatalog(ingredients []dbgen.Ingredient, batches []dbgen.Batch, lines []dbgen.BatchLine) catalog {
	c := catalog{
		ingredients: ingredients,
		batches:     batches,
		ingredient:  map[int64]dbgen.Ingredient{},
		batch:       map[int64]dbgen.Batch{},
		lines:       map[int64][]dbgen.BatchLine{},
	}
	for _, row := range ingredients {
		c.ingredient[row.ID] = row
	}
	for _, row := range batches {
		c.batch[row.ID] = row
	}
	for _, line := range lines {
		c.lines[line.BatchID] = append(c.lines[line.BatchID], line)
	}
	return c
}

// line describes what one line of a recipe uses.
func (c catalog) line(ingredientID, batchID *int64, quantity float64) RecipeLine {
	if ingredientID != nil {
		row := c.ingredient[*ingredientID]
		return RecipeLine{IngredientID: row.ID, Name: row.Name, Unit: StockUnit(row.Unit), Active: row.Active, Quantity: quantity}
	}
	row := c.batch[*batchID]
	return RecipeLine{BatchID: row.ID, Name: row.Name, Unit: StockUnit(row.Unit), Active: row.Active, Quantity: quantity}
}

// usedIn returns the batches that are still made whose recipe has a line that
// passes the test, by name.
func (c catalog) usedIn(uses func(dbgen.BatchLine) bool) []BatchName {
	found := []BatchName{}
	for _, batch := range c.batches {
		if batch.Active && slices.ContainsFunc(c.lines[batch.ID], uses) {
			found = append(found, BatchName{ID: batch.ID, Name: batch.Name})
		}
	}
	return found
}

// reaches reports whether a batch has the target in its recipe, also through
// the batches inside it.
func (c catalog) reaches(from, target int64) bool {
	seen := map[int64]bool{}
	var visit func(int64) bool
	visit = func(id int64) bool {
		if id == target {
			return true
		}
		if seen[id] {
			return false
		}
		seen[id] = true
		for _, line := range c.lines[id] {
			if line.InnerBatchID != nil && visit(*line.InnerBatchID) {
				return true
			}
		}
		return false
	}
	return visit(from)
}

// lineKey is what a line uses: an ingredient or a batch, the other is 0.
type lineKey struct{ ingredient, batch int64 }

// keptLines returns what a recipe uses now, which may stay in it when it can no
// longer be chosen.
func keptLines(lines []RecipeLineInput) map[lineKey]bool {
	kept := map[lineKey]bool{}
	for _, line := range lines {
		kept[lineKey{line.IngredientID, line.BatchID}] = true
	}
	return kept
}

// lineField is the field of the input that a mistake in a line is about.
func lineField(i int, line RecipeLineInput) string {
	if line.BatchID != 0 {
		return fmt.Sprintf("lines[%d].batchId", i)
	}
	return fmt.Sprintf("lines[%d].ingredientId", i)
}

// checkLines returns the lines of a recipe as they will be saved. Kept has what
// the recipe uses now, which may stay when it can no longer be chosen.
func (c catalog) checkLines(lines []RecipeLineInput, kept map[lineKey]bool) ([]RecipeLineInput, error) {
	seen := map[lineKey]bool{}
	checked := make([]RecipeLineInput, len(lines))
	for i, line := range lines {
		field := lineField(i, line)
		if (line.IngredientID == 0) == (line.BatchID == 0) {
			return nil, apierror.Invalid(field, "Pilih bahan atau batch.")
		}
		line.Quantity = round(line.Quantity)
		if line.Quantity <= 0 {
			return nil, apierror.Invalid(fmt.Sprintf("lines[%d].quantity", i), "Harus lebih dari 0.")
		}
		key := lineKey{line.IngredientID, line.BatchID}
		if seen[key] {
			return nil, apierror.Invalid(field, "Sudah ada di baris lain.")
		}
		seen[key] = true

		if line.IngredientID != 0 {
			row, found := c.ingredient[line.IngredientID]
			if !found || !row.Active && !kept[key] {
				return nil, apierror.Invalid(field, "Bahan ini tidak bisa dipilih lagi.")
			}
		} else {
			row, found := c.batch[line.BatchID]
			if !found || !row.Active && !kept[key] {
				return nil, apierror.Invalid(field, "Batch ini tidak bisa dipilih lagi.")
			}
		}
		checked[i] = line
	}
	return checked, nil
}

// describe writes lines for the change log, such as "Susu 200 ml".
func (c catalog) describe(lines []RecipeLineInput) []string {
	texts := make([]string, len(lines))
	for i, line := range lines {
		described := c.line(idOrNil(line.IngredientID), idOrNil(line.BatchID), line.Quantity)
		texts[i] = fmt.Sprintf("%s %s %s", described.Name, formatAmount(line.Quantity), described.Unit)
	}
	return texts
}

// idOrNil is how the database has an id that is not there.
func idOrNil(id int64) *int64 {
	if id == 0 {
		return nil
	}
	return &id
}
