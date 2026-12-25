package stock_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/stock"
)

// kitchen has Dika, the owner, Tari, who looks after the stock, and Rafi, who
// only manages products.
type kitchen struct {
	apitest.App
	t    *testing.T
	dika apitest.Device
	tari apitest.Device
	rafi apitest.Device
}

func open(t *testing.T) kitchen {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Stok', '{stock}'), ('Menu', '{products}')")
	return kitchen{
		App:  app,
		t:    t,
		dika: app.LoggedIn(apitest.Username, apitest.Password),
		tari: app.AddEmployee("Tari", "Stok"),
		rafi: app.AddEmployee("Rafi", "Menu"),
	}
}

func (k kitchen) ingredients() []stock.Ingredient {
	k.t.Helper()
	answer := k.tari.Send(http.MethodGet, "/ingredients", nil)
	if strings.Contains(answer.Body, "null") {
		k.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[[]stock.Ingredient](k.t, answer)
}

func (k kitchen) batches() []stock.Batch {
	k.t.Helper()
	answer := k.tari.Send(http.MethodGet, "/batches", nil)
	if strings.Contains(answer.Body, "null") {
		k.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[[]stock.Batch](k.t, answer)
}

func (k kitchen) addIngredient(name string, unit stock.StockUnit) stock.Ingredient {
	k.t.Helper()
	answer := k.tari.Send(http.MethodPost, "/ingredients", stock.IngredientInput{Name: name, Unit: unit})
	apitest.Expect(k.t, answer, http.StatusCreated, "")
	return apitest.Read[stock.Ingredient](k.t, answer)
}

func (k kitchen) tryBatch(input stock.BatchInput) apitest.Response {
	k.t.Helper()
	return k.tari.Send(http.MethodPost, "/batches", input)
}

func (k kitchen) addBatch(input stock.BatchInput) stock.Batch {
	k.t.Helper()
	answer := k.tryBatch(input)
	if answer.Status != http.StatusCreated {
		k.t.Fatalf("adding %s: %d %s", input.Name, answer.Status, answer.Body)
	}
	return apitest.Read[stock.Batch](k.t, answer)
}

func (k kitchen) editBatch(batch stock.Batch, change func(*stock.BatchInput)) apitest.Response {
	k.t.Helper()
	edit := stock.BatchEdit{Version: batch.Version, BatchInput: inputOf(batch)}
	change(&edit.BatchInput)
	return k.tari.Send(http.MethodPut, fmt.Sprintf("/batches/%d", batch.ID), edit)
}

// inputOf returns what the form sends if nobody changes anything.
func inputOf(batch stock.Batch) stock.BatchInput {
	input := stock.BatchInput{Name: batch.Name, Unit: batch.Unit, Yield: batch.Yield}
	for _, line := range batch.Lines {
		input.Lines = append(input.Lines, stock.RecipeLineInput{IngredientID: line.IngredientID, BatchID: line.BatchID, Quantity: line.Quantity})
	}
	return input
}

func ingredient(item stock.Ingredient, quantity float64) stock.RecipeLineInput {
	return stock.RecipeLineInput{IngredientID: item.ID, Quantity: quantity}
}

func batch(item stock.Batch, quantity float64) stock.RecipeLineInput {
	return stock.RecipeLineInput{BatchID: item.ID, Quantity: quantity}
}

func TestIngredients(t *testing.T) {
	t.Parallel()
	k := open(t)
	if list := k.ingredients(); len(list) != 0 {
		t.Fatalf("a new café has ingredients: %v", list)
	}

	size := 1000.0004
	answer := k.tari.Send(http.MethodPost, "/ingredients", stock.IngredientInput{Name: "  Susu \t segar ", Unit: stock.Millilitre, PackSize: &size, Minimum: 2000})
	apitest.Expect(t, answer, http.StatusCreated, `"name":"Susu segar"`)
	milk := apitest.Read[stock.Ingredient](t, answer)
	if milk.PackSize == nil || *milk.PackSize != 1000 || milk.Minimum != 2000 || !milk.Active || milk.Version != 1 {
		t.Errorf("saved %+v", milk)
	}
	k.addIngredient("Cup 16 oz", stock.Piece)
	k.addIngredient("biji kopi", stock.Gram)

	var names []string
	for _, item := range k.ingredients() {
		names = append(names, item.Name)
	}
	if want := []string{"biji kopi", "Cup 16 oz", "Susu segar"}; !reflect.DeepEqual(names, want) {
		t.Errorf("listed %v, want %v", names, want)
	}

	for name, input := range map[string]stock.IngredientInput{
		"name":     {Name: " ", Unit: stock.Gram},
		"unit":     {Name: "Es batu", Unit: stock.Portion},
		"packSize": {Name: "Es batu", Unit: stock.Gram, PackSize: new(0.0001)},
	} {
		apitest.Expect(t, k.tari.Send(http.MethodPost, "/ingredients", input), http.StatusUnprocessableEntity, fmt.Sprintf(`"name":"%s"`, name))
	}
	apitest.Expect(t, k.tari.Send(http.MethodPost, "/ingredients", stock.IngredientInput{Name: "SUSU SEGAR", Unit: stock.Millilitre}),
		http.StatusUnprocessableEntity, "Sudah ada bahan dengan nama ini")
	apitest.Expect(t, k.tari.Send(http.MethodPost, "/ingredients", map[string]any{"name": "Es", "unit": "kg"}),
		http.StatusUnprocessableEntity, `"name":"unit"`)
	apitest.Expect(t, k.tari.Send(http.MethodPost, "/ingredients", map[string]any{"name": "Es", "unit": "g", "minimum": -1}),
		http.StatusUnprocessableEntity, "Minimal 0.")

	path := fmt.Sprintf("/ingredients/%d", milk.ID)
	edit := stock.IngredientEdit{Version: milk.Version, IngredientInput: stock.IngredientInput{Name: "Susu UHT", Unit: stock.Millilitre}}
	answer = k.tari.Send(http.MethodPut, path, edit)
	apitest.Expect(t, answer, http.StatusOK, `"name":"Susu UHT"`)
	if edited := apitest.Read[stock.Ingredient](t, answer); edited.PackSize != nil || edited.Minimum != 0 || edited.Version != 2 {
		t.Errorf("edited %+v", edited)
	}
	apitest.Expect(t, k.tari.Send(http.MethodPut, path, edit), http.StatusConflict, "baru saja diubah orang lain")
	apitest.Expect(t, k.tari.Send(http.MethodPut, "/ingredients/999", edit), http.StatusNotFound, "tidak ditemukan")

	apitest.Expect(t, k.tari.Send(http.MethodPut, path+"/active", map[string]any{"active": false}), http.StatusNoContent, "")
	apitest.Expect(t, k.tari.Send(http.MethodPut, path+"/active", map[string]any{"active": false}), http.StatusNoContent, "")
	if found := k.ingredients(); found[2].Active {
		t.Errorf("still active: %+v", found[2])
	}

	want := []string{
		`tari ingredient.added {"name": "Susu segar", "unit": "ml"}`,
		`tari ingredient.edited {"name": "Susu UHT", "changes": {"name": {"to": "Susu UHT", "from": "Susu segar"}, "minimum": {"to": 0, "from": 2000}, "packSize": {"to": 0, "from": 1000}}}`,
		`tari ingredient.switched_off {"name": "Susu UHT"}`,
	}
	if got := k.ChangeLog("ingredient", milk.ID); !reflect.DeepEqual(got, want) {
		t.Errorf("change log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestOnlyWithStockPermission(t *testing.T) {
	t.Parallel()
	k := open(t)
	for path, empty := range map[string]string{
		"/ingredients": "[]",
		"/batches":     "[]",
		"/stock":       `"levels":[]`,
		"/stock/purchases?from=2026-01-01&to=2026-01-31": "[]",
		"/menu-recipes": "[]",
		"/stock/usage?from=2026-01-01&to=2026-01-31": `"ingredients":[]`,
	} {
		apitest.Expect(t, k.rafi.Send(http.MethodGet, path, nil), http.StatusForbidden, "")
		apitest.Expect(t, k.dika.Send(http.MethodGet, path, nil), http.StatusOK, empty)
	}
	apitest.Expect(t, k.rafi.Send(http.MethodPost, "/ingredients", stock.IngredientInput{Name: "Es", Unit: stock.Gram}), http.StatusForbidden, "")
	apitest.Expect(t, k.rafi.Send(http.MethodPost, "/stock/purchases", stock.StockPurchaseInput{Date: "2026-01-01"}), http.StatusForbidden, "")
	apitest.Expect(t, k.rafi.Send(http.MethodPost, "/stock/usage/recount", stock.UsageRecountInput{From: "2026-01-01", To: "2026-01-31"}), http.StatusForbidden, "")
	apitest.Expect(t, k.rafi.Send(http.MethodPut, "/menu-recipes/1", stock.MenuRecipeEdit{}), http.StatusForbidden, "")

	var admin []string
	if err := k.DB.QueryRow(t.Context(), "SELECT permissions FROM roles WHERE code = 'admin'").Scan(&admin); err != nil {
		t.Fatal(err)
	}
	if !slices.Contains(admin, "stock") {
		t.Errorf("admins may not keep the stock: %v", admin)
	}
}

func TestBatches(t *testing.T) {
	t.Parallel()
	k := open(t)
	coffee := k.addIngredient("Biji kopi", stock.Gram)
	milk := k.addIngredient("Susu", stock.Millilitre)
	sugar := k.addIngredient("Gula aren", stock.Gram)
	water := k.addIngredient("Air", stock.Millilitre)

	syrup := k.addBatch(stock.BatchInput{Name: "Gula aren cair", Unit: stock.Millilitre, Yield: 1200, Lines: []stock.RecipeLineInput{
		ingredient(sugar, 1000), ingredient(water, 500),
	}})
	base := k.addBatch(stock.BatchInput{Name: " Base  Pacar ", Unit: stock.Portion, Yield: 8, Lines: []stock.RecipeLineInput{
		ingredient(coffee, 144), ingredient(milk, 1000.0004), batch(syrup, 120),
	}})
	want := []stock.RecipeLine{
		{IngredientID: coffee.ID, Name: "Biji kopi", Unit: stock.Gram, Active: true, Quantity: 144},
		{IngredientID: milk.ID, Name: "Susu", Unit: stock.Millilitre, Active: true, Quantity: 1000},
		{BatchID: syrup.ID, Name: "Gula aren cair", Unit: stock.Millilitre, Active: true, Quantity: 120},
	}
	if base.Name != "Base Pacar" || base.Yield != 8 || !reflect.DeepEqual(base.Lines, want) {
		t.Errorf("saved %+v", base)
	}

	list := k.batches()
	if len(list) != 2 || list[0].Name != "Base Pacar" || !reflect.DeepEqual(list[1].UsedIn, []stock.BatchName{{ID: base.ID, Name: "Base Pacar"}}) {
		t.Errorf("listed %+v", list)
	}
	for _, item := range k.ingredients() {
		if item.Name == "Gula aren" && !reflect.DeepEqual(item.UsedIn, []stock.BatchName{{ID: syrup.ID, Name: "Gula aren cair"}}) {
			t.Errorf("sugar is used in %v", item.UsedIn)
		}
	}

	for _, wrong := range []struct {
		lines []stock.RecipeLineInput
		text  string
	}{
		{[]stock.RecipeLineInput{{Quantity: 1}}, `"name":"lines[0].ingredientId","message":"Pilih bahan atau batch."`},
		{[]stock.RecipeLineInput{{IngredientID: milk.ID, BatchID: syrup.ID, Quantity: 1}}, `"name":"lines[0].batchId","message":"Pilih bahan atau batch."`},
		{[]stock.RecipeLineInput{ingredient(milk, 1), ingredient(milk, 2)}, `"name":"lines[1].ingredientId","message":"Sudah ada di baris lain."`},
		{[]stock.RecipeLineInput{ingredient(milk, 0.0004)}, `"name":"lines[0].quantity","message":"Harus lebih dari 0."`},
		{[]stock.RecipeLineInput{ingredient(milk, -1)}, `"name":"lines[0].quantity","message":"Harus lebih dari 0."`},
		{[]stock.RecipeLineInput{ingredient(stock.Ingredient{ID: 999}, 1)}, `"name":"lines[0].ingredientId","message":"Bahan ini tidak bisa`},
		{[]stock.RecipeLineInput{batch(stock.Batch{ID: 999}, 1)}, `"name":"lines[0].batchId","message":"Batch ini tidak bisa`},
		{[]stock.RecipeLineInput{}, `"name":"lines"`},
	} {
		apitest.Expect(t, k.tryBatch(stock.BatchInput{Name: "Cold brew", Unit: stock.Millilitre, Yield: 1000, Lines: wrong.lines}), http.StatusUnprocessableEntity, wrong.text)
	}
	apitest.Expect(t, k.tryBatch(stock.BatchInput{Name: "gula AREN cair", Unit: stock.Millilitre, Yield: 1, Lines: []stock.RecipeLineInput{ingredient(sugar, 1)}}),
		http.StatusUnprocessableEntity, "Sudah ada batch dengan nama ini")
	apitest.Expect(t, k.tryBatch(stock.BatchInput{Name: "Cold brew", Unit: stock.Millilitre, Yield: 0, Lines: []stock.RecipeLineInput{ingredient(water, 1)}}),
		http.StatusUnprocessableEntity, `"name":"yield"`)

	// A batch cannot go round in a circle.
	apitest.Expect(t, k.editBatch(syrup, func(input *stock.BatchInput) { input.Lines = append(input.Lines, batch(syrup, 1)) }),
		http.StatusUnprocessableEntity, "Batch tidak bisa memakai dirinya sendiri.")
	apitest.Expect(t, k.editBatch(syrup, func(input *stock.BatchInput) { input.Lines = append(input.Lines, batch(base, 1)) }),
		http.StatusUnprocessableEntity, "Base Pacar sudah memakai batch ini")
	latte := k.addBatch(stock.BatchInput{Name: "Latte", Unit: stock.Portion, Yield: 1, Lines: []stock.RecipeLineInput{batch(base, 1)}})
	apitest.Expect(t, k.editBatch(syrup, func(input *stock.BatchInput) { input.Lines = append(input.Lines, batch(latte, 1)) }),
		http.StatusUnprocessableEntity, "Latte sudah memakai batch ini")

	// What is switched off cannot be chosen again, but recipes that have it keep it.
	apitest.Expect(t, k.tari.Send(http.MethodPut, fmt.Sprintf("/ingredients/%d/active", milk.ID), map[string]any{"active": false}), http.StatusNoContent, "")
	answer := k.editBatch(base, func(input *stock.BatchInput) { input.Yield = 10 })
	apitest.Expect(t, answer, http.StatusOK, `"active":false`)
	base = apitest.Read[stock.Batch](t, answer)
	apitest.Expect(t, k.editBatch(syrup, func(input *stock.BatchInput) { input.Lines = append(input.Lines, ingredient(milk, 1)) }),
		http.StatusUnprocessableEntity, "Bahan ini tidak bisa dipilih lagi.")
	apitest.Expect(t, k.editBatch(syrup, func(input *stock.BatchInput) {}), http.StatusOK, `"version":2`)
	apitest.Expect(t, k.editBatch(syrup, func(input *stock.BatchInput) {}), http.StatusConflict, "baru saja diubah orang lain")

	apitest.Expect(t, k.tari.Send(http.MethodPut, fmt.Sprintf("/batches/%d/active", latte.ID), map[string]any{"active": false}), http.StatusNoContent, "")
	if found := k.batches(); !reflect.DeepEqual(found[0].UsedIn, []stock.BatchName{}) {
		t.Errorf("a batch that is switched off still counts: %+v", found[0].UsedIn)
	}

	wantLog := []string{
		`tari batch.added {"name": "Base Pacar", "lines": ["Biji kopi 144 g", "Susu 1000 ml", "Gula aren cair 120 ml"], "yield": "8 porsi"}`,
		`tari batch.edited {"name": "Base Pacar", "changes": {"yield": {"to": 10, "from": 8}}}`,
	}
	if got := k.ChangeLog("batch", base.ID); !reflect.DeepEqual(got, wantLog) {
		t.Errorf("change log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(wantLog, "\n"))
	}
}

// Two batches that are made to use each other at the same time: one of them
// has to wait, and then notices.
func TestCircleAtOnce(t *testing.T) {
	t.Parallel()
	k := open(t)
	water := k.addIngredient("Air", stock.Millilitre)
	first := k.addBatch(stock.BatchInput{Name: "Satu", Unit: stock.Portion, Yield: 1, Lines: []stock.RecipeLineInput{ingredient(water, 1)}})
	second := k.addBatch(stock.BatchInput{Name: "Dua", Unit: stock.Portion, Yield: 1, Lines: []stock.RecipeLineInput{ingredient(water, 1)}})

	answers := k.ManyAtOnce(2, "batch_lines", func(i int) apitest.Response {
		if i == 0 {
			return k.editBatch(first, func(input *stock.BatchInput) { input.Lines = append(input.Lines, batch(second, 1)) })
		}
		return k.editBatch(second, func(input *stock.BatchInput) { input.Lines = append(input.Lines, batch(first, 1)) })
	})
	var statuses []int
	for _, answer := range answers {
		statuses = append(statuses, answer.Status)
	}
	slices.Sort(statuses)
	if want := []int{http.StatusOK, http.StatusUnprocessableEntity}; !reflect.DeepEqual(statuses, want) {
		t.Errorf("answered %v, want %v", statuses, want)
	}
}
