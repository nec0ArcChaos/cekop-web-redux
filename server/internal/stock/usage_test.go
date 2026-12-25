package stock_test

import (
	"fmt"
	"maps"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/sales"
	"ceritakopi/server/internal/stock"
)

// code finds an item on the menu by what people call it, such as "Latte, Panas".
func (k kitchen) code(name string) string {
	k.t.Helper()
	for _, category := range apitest.Read[[]products.Category](k.t, k.dika.Send(http.MethodGet, "/menu", nil)) {
		for _, product := range category.Products {
			for _, variant := range product.Variants {
				if strings.TrimSuffix(product.Name+", "+variant.Name, ", ") == name {
					return variant.Code
				}
			}
		}
	}
	k.t.Fatalf("%s is not on the menu", name)
	return ""
}

// sold is how many of each were sold.
type sold map[string]int32

// importDay imports what was sold on a day as a file filled in by hand, which
// owners may do.
func (k kitchen) importDay(date string, items sold, dryRun bool) {
	k.t.Helper()
	file := sales.SalesFile{Date: date, Items: []sales.FileItem{}}
	for _, name := range slices.Sorted(maps.Keys(items)) {
		item := sales.FileItem{Code: k.code(name), Name: name, Price: 10000, Quantity: items[name]}
		file.Items = append(file.Items, item)
		file.Total += item.Price * int64(item.Quantity)
	}
	file.Orders = int32(len(file.Items))
	file.Cash = file.Total
	answer := k.dika.Send(http.MethodPost, "/sales/import", sales.SalesImport{Days: []sales.SalesFile{file}, DryRun: dryRun})
	apitest.Expect(k.t, answer, http.StatusOK, "")
}

func (k kitchen) usage(query string) stock.StockUsage {
	k.t.Helper()
	answer := k.tari.Send(http.MethodGet, "/stock/usage?"+query, nil)
	apitest.Expect(k.t, answer, http.StatusOK, "")
	if strings.Contains(answer.Body, "null") {
		k.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[stock.StockUsage](k.t, answer)
}

// describeUsage writes down what was used, such as "Susu 500 ml Rp10000".
func describeUsage(usage stock.StockUsage) []string {
	texts := []string{}
	for _, used := range usage.Ingredients {
		text := fmt.Sprintf("%s %v %s Rp%d", used.Name, used.Quantity, used.Unit, used.Cost)
		if used.Unpriced {
			text += " unpriced"
		}
		texts = append(texts, text)
	}
	for _, item := range usage.WithoutRecipe {
		texts = append(texts, fmt.Sprintf("without %s %s %d %v", item.Source, item.Name, item.Quantity, item.HasRecipe))
	}
	return texts
}

// latteBar sells Latte with a base of ten portions, in a cup. Iced latte also
// has ice, which was never bought. Tubruk has no recipe.
type latteBar struct {
	kitchen
	milk, coffee, cup, ice stock.Ingredient
	base                   stock.Batch
}

func openLatteBar(t *testing.T) latteBar {
	t.Helper()
	k := open(t)
	k.addMenu()
	bar := latteBar{
		kitchen: k,
		milk:    k.addIngredient("Susu", stock.Millilitre),
		coffee:  k.addIngredient("Biji kopi", stock.Gram),
		cup:     k.addIngredient("Cup", stock.Piece),
		ice:     k.addIngredient("Es", stock.Gram),
	}
	bar.base = k.addBatch(stock.BatchInput{Name: "Base latte", Unit: stock.Portion, Yield: 10, Lines: []stock.RecipeLineInput{
		ingredient(bar.coffee, 150), ingredient(bar.milk, 1000),
	}})
	k.buy(stock.StockPurchaseInput{Date: "2026-01-05", Lines: []stock.StockPurchaseLine{
		line(bar.milk, 1000, 20_000), line(bar.coffee, 1000, 200_000), line(bar.cup, 100, 50_000),
	}})
	k.saveRecipe(k.menuItem("Latte, Panas"), batch(bar.base, 1), ingredient(bar.cup, 1))
	k.saveRecipe(k.menuItem("Latte, Dingin"), batch(bar.base, 1), ingredient(bar.cup, 1), ingredient(bar.ice, 150))
	return bar
}

func TestSalesTakeFromTheStock(t *testing.T) {
	t.Parallel()
	bar := openLatteBar(t)
	bar.importDay("2026-02-01", sold{"Latte, Panas": 3, "Latte, Dingin": 2, "Tubruk": 4}, false)
	// The POS can sell what the menu here does not have.
	bar.Exec(`INSERT INTO sale_items (sale_id, variant_id, code, name, quantity, price)
		SELECT id, NULL, 'X-1', 'Kue lama', 1, 10000 FROM sales WHERE cancelled_at IS NULL`)

	feb := bar.usage("from=2026-02-01&to=2026-02-28")
	// Five portions of base are 75 g of coffee and 500 ml of milk.
	want := []string{
		"Biji kopi 75 g Rp15000",
		"Susu 500 ml Rp10000",
		"Cup 5 pcs Rp2500",
		"Es 300 g Rp0 unpriced",
		"without cafe Tubruk 4 false",
		"without cafe Kue lama 1 false",
	}
	if got := describeUsage(feb); !reflect.DeepEqual(got, want) {
		t.Errorf("used %q, want %q", got, want)
	}
	if feb.Cost != 27500 || feb.Cafe != 27500 || feb.Reservations != 0 {
		t.Errorf("worth %d: %d by the café and %d by reservations", feb.Cost, feb.Cafe, feb.Reservations)
	}
	if got := bar.usage("from=2026-02-01&to=2026-02-01&source=reservations"); len(got.Ingredients) != 0 || len(got.WithoutRecipe) != 0 || got.Cost != 0 {
		t.Errorf("reservations used %+v", got)
	}
	if got := bar.usage("from=2026-01-01&to=2026-01-31"); len(got.Ingredients) != 0 {
		t.Errorf("used before it was sold: %+v", got)
	}

	now := bar.stockOn("2026-02-01")
	expectLevel(t, now, bar.milk, 500, 20, 10_000)
	expectLevel(t, now, bar.ice, -300, 0, 0)
	for _, level := range now.Levels {
		// What was used on the one day it sold lasts another day.
		if level.IngredientID == bar.milk.ID && (level.DaysLeft == nil || *level.DaysLeft != 1) {
			t.Errorf("milk lasts %v days", level.DaysLeft)
		}
		if level.IngredientID == bar.ice.ID && level.DaysLeft != nil {
			t.Errorf("ice that is missing lasts %v days", *level.DaysLeft)
		}
	}

	answer := bar.tari.Send(http.MethodGet, fmt.Sprintf("/ingredients/%d/history?from=2026-02-01&to=2026-02-28", bar.milk.ID), nil)
	apitest.Expect(t, answer, http.StatusOK, "")
	history := apitest.Read[stock.IngredientHistory](t, answer)
	moved := stock.StockMovement{Date: "2026-02-01", Kind: stock.MovementSale, Quantity: -500, Amount: 10_000, Balance: 500}
	if history.Before != 1000 || history.After != 500 || !reflect.DeepEqual(history.Movements, []stock.StockMovement{moved}) {
		t.Errorf("history %+v", history)
	}

	// A new recipe is for what is sold afterwards, until those days are
	// counted again.
	bar.saveRecipe(bar.menuItem("Tubruk"), ingredient(bar.coffee, 15))
	bar.saveRecipe(bar.menuItem("Latte, Panas"), batch(bar.base, 2), ingredient(bar.cup, 1))
	if got := describeUsage(bar.usage("from=2026-02-01&to=2026-02-01")); !slices.Contains(got, "without cafe Tubruk 4 true") || got[0] != "Biji kopi 75 g Rp15000" {
		t.Errorf("before counting again: %q", got)
	}
	answer = bar.tari.Send(http.MethodPost, "/stock/usage/recount", stock.UsageRecountInput{From: "2026-02-01", To: "2026-02-28"})
	apitest.Expect(t, answer, http.StatusOK, "")
	if got := apitest.Read[stock.UsageRecount](t, answer); got != (stock.UsageRecount{Sales: 1}) {
		t.Errorf("counted %+v again", got)
	}
	// Eight portions of base and four times 15 g.
	want = []string{
		"Biji kopi 180 g Rp36000",
		"Susu 800 ml Rp16000",
		"Cup 5 pcs Rp2500",
		"Es 300 g Rp0 unpriced",
		"without cafe Kue lama 1 false",
	}
	if got := describeUsage(bar.usage("from=2026-02-01&to=2026-02-01")); !reflect.DeepEqual(got, want) {
		t.Errorf("after counting again: %q, want %q", got, want)
	}
	var logged []string
	rows, err := bar.DB.Query(t.Context(), "SELECT concat_ws(' ', action, details) FROM change_log WHERE action LIKE 'stock_usage.%'")
	if err == nil {
		for rows.Next() {
			var entry string
			if err := rows.Scan(&entry); err != nil {
				t.Fatal(err)
			}
			logged = append(logged, entry)
		}
	}
	if wantLog := []string{`stock_usage.recounted {"to": "2026-02-28", "from": "2026-02-01", "sales": 1, "reservations": 0}`}; err != nil || !reflect.DeepEqual(logged, wantLog) {
		t.Errorf("logged %q (%v), want %q", logged, err, wantLog)
	}
}

func TestReplacedSalesNoLongerCount(t *testing.T) {
	t.Parallel()
	bar := openLatteBar(t)
	bar.importDay("2026-02-01", sold{"Latte, Panas": 3}, true)
	if got := bar.usage("from=2026-02-01&to=2026-02-01"); len(got.Ingredients) != 0 {
		t.Errorf("a dry run used %q", describeUsage(got))
	}

	bar.importDay("2026-02-01", sold{"Latte, Panas": 3}, false)
	bar.importDay("2026-02-01", sold{"Latte, Panas": 1}, false)
	if got := describeUsage(bar.usage("from=2026-02-01&to=2026-02-01")); !slices.Contains(got, "Susu 100 ml Rp2000") {
		t.Errorf("after a file was replaced: %q", got)
	}

	answer := bar.dika.Send(http.MethodGet, "/sales/2026-02-01", nil)
	day := apitest.Read[sales.DaySales](t, answer)
	cancel := sales.SalesCancellation{Version: day.Version, Reason: "Salah tanggal"}
	apitest.Expect(t, bar.dika.Send(http.MethodPut, "/sales/2026-02-01/cancellation", cancel), http.StatusNoContent, "")
	if got := bar.usage("from=2026-02-01&to=2026-02-01"); len(got.Ingredients) != 0 || len(got.WithoutRecipe) != 0 {
		t.Errorf("a cancelled day used %q", describeUsage(got))
	}
	expectLevel(t, bar.stockOn("2026-02-01"), bar.milk, 1000, 20, 20_000)

	apitest.Expect(t, bar.tari.Send(http.MethodGet, "/stock/usage?from=2026-02-01&to=2027-02-02", nil), http.StatusUnprocessableEntity, "satu tahun")
	apitest.Expect(t, bar.tari.Send(http.MethodGet, "/stock/usage?from=2026-02-01&to=2026-02-01&source=pos", nil), http.StatusUnprocessableEntity, "")
	apitest.Expect(t, bar.tari.Send(http.MethodPost, "/stock/usage/recount", stock.UsageRecountInput{From: "2026-02-02", To: "2026-02-01"}), http.StatusUnprocessableEntity, "satu tahun")
}
