package stock

import (
	"reflect"
	"testing"

	"ceritakopi/server/internal/dbgen"
)

// pacar is a café with a base for eight cups that has liquid palm sugar in it,
// which is a batch of its own.
func pacar() catalog {
	return newCatalog(
		[]dbgen.Ingredient{
			{ID: 4, Name: "Air", Unit: "ml"},
			{ID: 2, Name: "Biji kopi", Unit: "g"},
			{ID: 5, Name: "Cup", Unit: "pcs"},
			{ID: 3, Name: "Gula aren", Unit: "g"},
			{ID: 1, Name: "Susu", Unit: "ml"},
		},
		[]dbgen.Batch{
			{ID: 11, Name: "Base Pacar", Unit: "porsi", Yield: 8},
			{ID: 10, Name: "Gula cair", Unit: "ml", Yield: 500},
		},
		[]dbgen.BatchLine{
			{BatchID: 10, Position: 0, IngredientID: new(int64(3)), Quantity: 250},
			{BatchID: 10, Position: 1, IngredientID: new(int64(4)), Quantity: 300},
			{BatchID: 11, Position: 0, IngredientID: new(int64(2)), Quantity: 120},
			{BatchID: 11, Position: 1, IngredientID: new(int64(1)), Quantity: 800},
			{BatchID: 11, Position: 2, InnerBatchID: new(int64(10)), Quantity: 100},
		},
	)
}

// kopiSusuPacar is a portion of the base in a cup.
var kopiSusuPacar = []RecipeLineInput{{BatchID: 11, Quantity: 1}, {IngredientID: 5, Quantity: 1}}

func TestExpand(t *testing.T) {
	takes := map[int64]float64{}
	pacar().expand(kopiSusuPacar, 2, takes)
	// Two eighths of the base, and of the 100 ml of sugar in it, 25 ml out of
	// 500: a twentieth of what goes into the sugar.
	want := map[int64]float64{2: 30, 1: 200, 3: 12.5, 4: 15, 5: 2}
	if !reflect.DeepEqual(takes, want) {
		t.Errorf("two cups take %v, want %v", takes, want)
	}

	pacar().expand([]RecipeLineInput{{IngredientID: 1, Quantity: 50}}, 1, takes)
	if takes[1] != 250 {
		t.Errorf("milk on top of what was there: %v", takes[1])
	}
}

func TestCost(t *testing.T) {
	levels := map[int64]level{
		1: {quantity: 1000, average: 18, priced: true},
		2: {quantity: 500, average: 250, priced: true},
		// Given away, so it costs nothing, but it has a price.
		4: {quantity: 0, average: 0, priced: true},
		5: {quantity: -3, average: 500, priced: true},
	}
	cost, unpriced := pacar().cost(kopiSusuPacar, levels)
	// 15 g of coffee, 100 ml of milk and a cup. The palm sugar was never bought.
	if cost != 15*250+100*18+500 || !reflect.DeepEqual(unpriced, []string{"Gula aren"}) {
		t.Errorf("a cup costs %d without %v", cost, unpriced)
	}

	// The water costs nothing, and the sugar has no price yet.
	if cost, unpriced := pacar().cost(pacar().recipeOf(10), levels); cost != 0 || !reflect.DeepEqual(unpriced, []string{"Gula aren"}) {
		t.Errorf("a batch of sugar costs %d without %v", cost, unpriced)
	}
}
