package stock_test

import (
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/stock"
)

// addMenu puts Latte in two variants and Tubruk in one on the menu.
func (k kitchen) addMenu() {
	k.t.Helper()
	coffee := apitest.Read[[]products.Category](k.t, k.dika.Send(http.MethodGet, "/menu", nil))[0].ID
	for _, product := range []products.ProductInput{
		{Name: "Latte", CategoryID: coffee, Variants: []products.VariantInput{{Name: "Panas", Price: 20000}, {Name: "Dingin", Price: 22000}}},
		{Name: "Tubruk", CategoryID: coffee, Variants: []products.VariantInput{{Price: 12000}}},
	} {
		apitest.Expect(k.t, k.dika.Send(http.MethodPost, "/products", product), http.StatusNoContent, "")
	}
}

func (k kitchen) menu() []stock.MenuRecipe {
	k.t.Helper()
	answer := k.tari.Send(http.MethodGet, "/menu-recipes", nil)
	apitest.Expect(k.t, answer, http.StatusOK, "")
	if strings.Contains(answer.Body, "null") {
		k.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[[]stock.MenuRecipe](k.t, answer)
}

// menuItem finds an item by what people call it, such as "Latte, Panas".
func (k kitchen) menuItem(name string) stock.MenuRecipe {
	k.t.Helper()
	for _, item := range k.menu() {
		if strings.TrimSuffix(item.Product+", "+item.Variant, ", ") == name {
			return item
		}
	}
	k.t.Fatalf("%s is not on the menu", name)
	return stock.MenuRecipe{}
}

func (k kitchen) trySaveRecipe(item stock.MenuRecipe, lines ...stock.RecipeLineInput) apitest.Response {
	k.t.Helper()
	edit := stock.MenuRecipeEdit{Version: item.Version, Lines: lines}
	return k.tari.Send(http.MethodPut, fmt.Sprintf("/menu-recipes/%d", item.VariantID), edit)
}

func (k kitchen) saveRecipe(item stock.MenuRecipe, lines ...stock.RecipeLineInput) stock.MenuRecipe {
	k.t.Helper()
	answer := k.trySaveRecipe(item, lines...)
	apitest.Expect(k.t, answer, http.StatusOK, "")
	return apitest.Read[stock.MenuRecipe](k.t, answer)
}

// describeLines writes a recipe down, such as "Susu 100 ml".
func describeLines(lines []stock.RecipeLine) []string {
	texts := []string{}
	for _, line := range lines {
		texts = append(texts, fmt.Sprintf("%s %v %s", line.Name, line.Quantity, line.Unit))
	}
	return texts
}

func TestMenuRecipes(t *testing.T) {
	t.Parallel()
	k := open(t)
	k.addMenu()
	var names []string
	for _, item := range k.menu() {
		names = append(names, fmt.Sprintf("%s %s %s %d v%d", item.Category, item.Product, item.Variant, item.Price, item.Version))
		if len(item.Lines) != 0 || item.Cost != 0 || !item.OnMenu {
			t.Errorf("a new item has %+v", item)
		}
	}
	if want := []string{"Kopi Latte Panas 20000 v0", "Kopi Latte Dingin 22000 v0", "Kopi Tubruk  12000 v0"}; !reflect.DeepEqual(names, want) {
		t.Errorf("listed %v, want %v", names, want)
	}

	milk := k.addIngredient("Susu", stock.Millilitre)
	coffee := k.addIngredient("Biji kopi", stock.Gram)
	cup := k.addIngredient("Cup", stock.Piece)
	ice := k.addIngredient("Es", stock.Gram)
	base := k.addBatch(stock.BatchInput{Name: "Base latte", Unit: stock.Portion, Yield: 10, Lines: []stock.RecipeLineInput{
		ingredient(coffee, 150), ingredient(milk, 1000),
	}})
	k.buy(stock.StockPurchaseInput{Date: "2026-01-05", Lines: []stock.StockPurchaseLine{
		line(milk, 1000, 20_000), line(coffee, 1000, 200_000), line(cup, 100, 50_000),
	}})

	iced := k.saveRecipe(k.menuItem("Latte, Dingin"), batch(base, 1), ingredient(cup, 1), ingredient(ice, 150))
	if got, want := describeLines(iced.Lines), []string{"Base latte 1 porsi", "Cup 1 pcs", "Es 150 g"}; !reflect.DeepEqual(got, want) {
		t.Errorf("saved %v, want %v", got, want)
	}
	// A portion is 15 g of coffee and 100 ml of milk. Ice was never bought.
	if iced.Version != 1 || iced.Cost != 15*200+100*20+500 || !reflect.DeepEqual(iced.Unpriced, []string{"Es"}) || iced.SavedBy != "Tari" || iced.SavedAt == nil {
		t.Errorf("saved %+v", iced)
	}
	if got := k.menuItem("Latte, Dingin"); !reflect.DeepEqual(got, iced) {
		t.Errorf("listed %+v, saved %+v", got, iced)
	}
	if got := k.batches()[0]; got.Cost != 150*200+1000*20 || len(got.Unpriced) != 0 {
		t.Errorf("a batch of base costs %d without %v", got.Cost, got.Unpriced)
	}

	// Someone else saved it in the meantime.
	apitest.Expect(t, k.trySaveRecipe(k.menuItem("Latte, Panas"), batch(base, 1)), http.StatusOK, "")
	stale := k.menuItem("Latte, Panas")
	stale.Version = 0
	apitest.Expect(t, k.trySaveRecipe(stale, batch(base, 2)), http.StatusConflict, "baru saja diubah")

	edited := k.saveRecipe(iced, batch(base, 1), ingredient(cup, 1), ingredient(ice, 200))
	if edited.Version != 2 {
		t.Errorf("edited %+v", edited)
	}
	// Saving the same again changes nothing worth writing down.
	k.saveRecipe(edited, batch(base, 1), ingredient(cup, 1), ingredient(ice, 200))
	wantLog := []string{
		`tari menu_recipe.added {"name": "Latte, Dingin", "lines": ["Base latte 1 porsi", "Cup 1 pcs", "Es 150 g"]}`,
		`tari menu_recipe.edited {"name": "Latte, Dingin", "changes": {"lines": {"to": ["Base latte 1 porsi", "Cup 1 pcs", "Es 200 g"], "from": ["Base latte 1 porsi", "Cup 1 pcs", "Es 150 g"]}}}`,
	}
	if got := k.ChangeLog("menu_recipe", iced.VariantID); !reflect.DeepEqual(got, wantLog) {
		t.Errorf("logged %q, want %q", got, wantLog)
	}

	// What is no longer sold keeps its recipe. Without one, it is gone.
	k.Exec("UPDATE product_variants SET active = false")
	names = nil
	for _, item := range k.menu() {
		names = append(names, fmt.Sprintf("%s %s %v", item.Product, item.Variant, item.OnMenu))
	}
	if want := []string{"Latte Panas false", "Latte Dingin false"}; !reflect.DeepEqual(names, want) {
		t.Errorf("after the menu changed: %v, want %v", names, want)
	}
}

func TestMenuRecipeMistakes(t *testing.T) {
	t.Parallel()
	k := open(t)
	k.addMenu()
	milk := k.addIngredient("Susu", stock.Millilitre)
	sugar := k.addIngredient("Gula", stock.Gram)
	tubruk := k.menuItem("Tubruk")

	for _, tried := range []struct {
		lines  []stock.RecipeLineInput
		status int
		text   string
	}{
		{nil, http.StatusUnprocessableEntity, "lines"},
		{[]stock.RecipeLineInput{{Quantity: 1}}, http.StatusUnprocessableEntity, "Pilih bahan atau batch."},
		{[]stock.RecipeLineInput{{IngredientID: 999, Quantity: 1}}, http.StatusUnprocessableEntity, "tidak bisa dipilih lagi"},
		{[]stock.RecipeLineInput{{BatchID: 999, Quantity: 1}}, http.StatusUnprocessableEntity, "tidak bisa dipilih lagi"},
		{[]stock.RecipeLineInput{ingredient(milk, 0.0004)}, http.StatusUnprocessableEntity, "Harus lebih dari 0."},
		{[]stock.RecipeLineInput{ingredient(milk, 10), ingredient(milk, 20)}, http.StatusUnprocessableEntity, "Sudah ada di baris lain."},
	} {
		apitest.Expect(t, k.trySaveRecipe(tubruk, tried.lines...), tried.status, tried.text)
	}
	missing := tubruk
	missing.VariantID = 999
	apitest.Expect(t, k.trySaveRecipe(missing, ingredient(milk, 10)), http.StatusNotFound, "Menu ini tidak ditemukan.")
	apitest.Expect(t, k.rafi.Send(http.MethodGet, "/menu-recipes", nil), http.StatusForbidden, "")

	// What is switched off stays in a recipe that has it, but cannot be added.
	saved := k.saveRecipe(tubruk, ingredient(sugar, 10))
	apitest.Expect(t, k.tari.Send(http.MethodPut, fmt.Sprintf("/ingredients/%d/active", sugar.ID), map[string]bool{"active": false}), http.StatusNoContent, "")
	saved = k.saveRecipe(saved, ingredient(sugar, 12))
	apitest.Expect(t, k.trySaveRecipe(k.menuItem("Latte, Panas"), ingredient(sugar, 5)), http.StatusUnprocessableEntity, "tidak bisa dipilih lagi")
	if saved.Version != 2 || !reflect.DeepEqual(describeLines(saved.Lines), []string{"Gula 12 g"}) || saved.Lines[0].Active {
		t.Errorf("kept %+v", saved)
	}
}
