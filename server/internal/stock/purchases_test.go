package stock_test

import (
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/stock"
)

func (k kitchen) buy(input stock.StockPurchaseInput) []stock.StockPurchase {
	k.t.Helper()
	answer := k.tari.Send(http.MethodPost, "/stock/purchases", input)
	apitest.Expect(k.t, answer, http.StatusCreated, "")
	return apitest.Read[[]stock.StockPurchase](k.t, answer)
}

func (k kitchen) stockOn(date string) stock.StockOverview {
	k.t.Helper()
	answer := k.tari.Send(http.MethodGet, "/stock?date="+date, nil)
	apitest.Expect(k.t, answer, http.StatusOK, "")
	return apitest.Read[stock.StockOverview](k.t, answer)
}

// expectLevel checks what is left of an ingredient, and what one unit cost.
func expectLevel(t *testing.T, overview stock.StockOverview, item stock.Ingredient, quantity, average float64, value int64) {
	t.Helper()
	for _, got := range overview.Levels {
		if got.IngredientID != item.ID {
			continue
		}
		if got.Quantity != quantity || got.Value != value || (got.AveragePrice == nil) != (average == 0) ||
			(got.AveragePrice != nil && *got.AveragePrice != average) {
			t.Errorf("%s on %s: %+v, want %v at %v, worth %d", item.Name, overview.Date, got, quantity, average, value)
		}
		return
	}
	t.Errorf("%s is missing on %s", item.Name, overview.Date)
}

func line(item stock.Ingredient, quantity float64, price int64) stock.StockPurchaseLine {
	return stock.StockPurchaseLine{IngredientID: item.ID, Quantity: quantity, Price: price}
}

func TestPurchases(t *testing.T) {
	t.Parallel()
	k := open(t)
	milk := k.addIngredient("Susu", stock.Millilitre)
	coffee := k.addIngredient("Biji kopi", stock.Gram)

	first := k.buy(stock.StockPurchaseInput{
		Date:  "2026-01-03",
		Shop:  " Pasar \n Kosambi ",
		Lines: []stock.StockPurchaseLine{line(milk, 2000, 36_000), line(coffee, 1000.0004, 250_000)},
	})
	if len(first) != 2 || first[0].Ingredient != "Susu" || first[1].Ingredient != "Biji kopi" {
		t.Fatalf("added %+v", first)
	}
	if got := first[1]; got.Quantity != 1000 || got.Unit != stock.Gram || got.Shop != "Pasar Kosambi" || got.AddedBy != "Tari" || got.Opening || got.Version != 1 {
		t.Errorf("saved %+v", got)
	}
	k.buy(stock.StockPurchaseInput{Date: "2026-01-01", Opening: true, Lines: []stock.StockPurchaseLine{line(coffee, 500, 100_000)}})
	later := k.buy(stock.StockPurchaseInput{Date: "2026-01-10", Note: "Promo", Lines: []stock.StockPurchaseLine{line(milk, 1000, 21_000)}})

	answer := k.tari.Send(http.MethodGet, "/stock/purchases?from=2026-01-02&to=2026-01-31", nil)
	apitest.Expect(t, answer, http.StatusOK, "")
	var dates []string
	for _, bought := range apitest.Read[[]stock.StockPurchase](t, answer) {
		dates = append(dates, fmt.Sprintf("%s %s", bought.Date, bought.Ingredient))
	}
	if want := []string{"2026-01-10 Susu", "2026-01-03 Biji kopi", "2026-01-03 Susu"}; !reflect.DeepEqual(dates, want) {
		t.Errorf("listed %v, want %v", dates, want)
	}

	before := k.stockOn("2025-12-31")
	expectLevel(t, before, milk, 0, 0, 0)
	if before.Value != 0 || len(before.Levels) != 2 {
		t.Errorf("before anything was bought: %+v", before)
	}
	expectLevel(t, k.stockOn("2026-01-05"), milk, 2000, 18, 36_000)
	now := k.stockOn("2026-01-31")
	expectLevel(t, now, milk, 3000, 19, 57_000)
	expectLevel(t, now, coffee, 1500, 350_000.0/1500, 350_000)
	if now.Value != 407_000 {
		t.Errorf("all of it is worth %d", now.Value)
	}

	path := fmt.Sprintf("/ingredients/%d/history?from=2026-01-05&to=2026-01-31", milk.ID)
	answer = k.tari.Send(http.MethodGet, path, nil)
	apitest.Expect(t, answer, http.StatusOK, "")
	history := apitest.Read[stock.IngredientHistory](t, answer)
	want := stock.IngredientHistory{Before: 2000, After: 3000, Movements: []stock.StockMovement{
		{Date: "2026-01-10", Kind: stock.MovementPurchase, Quantity: 1000, Amount: 21_000, PurchaseID: later[0].ID, Balance: 3000},
	}}
	if !reflect.DeepEqual(history, want) {
		t.Errorf("history %+v, want %+v", history, want)
	}
	path = fmt.Sprintf("/ingredients/%d/history?from=2026-01-01&to=2026-01-01", coffee.ID)
	apitest.Expect(t, k.tari.Send(http.MethodGet, path, nil), http.StatusOK, `"kind":"opening"`)

	cancel := fmt.Sprintf("/stock/purchases/%d/cancellation", later[0].ID)
	apitest.Expect(t, k.tari.Send(http.MethodPut, cancel, stock.StockPurchaseCancellation{Version: 1, Reason: " "}), http.StatusUnprocessableEntity, "Wajib diisi.")
	apitest.Expect(t, k.tari.Send(http.MethodPut, cancel, stock.StockPurchaseCancellation{Version: 2, Reason: "Salah"}), http.StatusConflict, "baru saja diubah")
	answer = k.tari.Send(http.MethodPut, cancel, stock.StockPurchaseCancellation{Version: 1, Reason: "Dobel"})
	apitest.Expect(t, answer, http.StatusOK, `"reason":"Dobel"`)
	if got := apitest.Read[stock.StockPurchase](t, answer); got.Cancelled == nil || got.Cancelled.By != "Tari" || got.Version != 2 {
		t.Errorf("cancelled %+v", got)
	}
	apitest.Expect(t, k.tari.Send(http.MethodPut, cancel, stock.StockPurchaseCancellation{Version: 2, Reason: "Dobel"}), http.StatusConflict, "sudah dibatalkan")
	expectLevel(t, k.stockOn("2026-01-31"), milk, 2000, 18, 36_000)
	apitest.Expect(t, k.tari.Send(http.MethodGet, fmt.Sprintf("/stock/purchases/%d", later[0].ID), nil), http.StatusOK, `"cancelled":`)

	wantLog := []string{
		`tari stock_purchase.added {"date": "2026-01-10", "price": 21000, "quantity": "1000 ml", "ingredient": "Susu"}`,
		`tari stock_purchase.cancelled {"date": "2026-01-10", "price": 21000, "reason": "Dobel", "ingredient": "Susu"}`,
	}
	if got := k.ChangeLog("stock_purchase", later[0].ID); !reflect.DeepEqual(got, wantLog) {
		t.Errorf("change log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(wantLog, "\n"))
	}
}

func TestPurchaseMistakes(t *testing.T) {
	t.Parallel()
	k := open(t)
	milk := k.addIngredient("Susu", stock.Millilitre)
	old := k.addIngredient("Susu lama", stock.Millilitre)
	apitest.Expect(t, k.tari.Send(http.MethodPut, fmt.Sprintf("/ingredients/%d/active", old.ID), map[string]any{"active": false}), http.StatusNoContent, "")

	for want, input := range map[string]stock.StockPurchaseInput{
		`"name":"date","message":"Tanggal ini belum tiba."`:                             {Date: "2999-01-01", Lines: []stock.StockPurchaseLine{line(milk, 1, 1)}},
		`"name":"date","message":"Cek lagi tahunnya."`:                                  {Date: "2019-12-31", Lines: []stock.StockPurchaseLine{line(milk, 1, 1)}},
		`"name":"lines[0].ingredientId","message":"Pilih bahannya."`:                    {Date: "2026-01-01", Lines: []stock.StockPurchaseLine{{IngredientID: 999, Quantity: 1}}},
		`"name":"lines[1].ingredientId","message":"Bahan ini tidak bisa dipilih lagi."`: {Date: "2026-01-01", Lines: []stock.StockPurchaseLine{line(milk, 1, 1), line(old, 1, 1)}},
		`"name":"lines[0].quantity","message":"Harus lebih dari 0."`:                    {Date: "2026-01-01", Lines: []stock.StockPurchaseLine{line(milk, 0.0004, 1)}},
		`"name":"lines"`: {Date: "2026-01-01", Lines: []stock.StockPurchaseLine{}},
	} {
		apitest.Expect(t, k.tari.Send(http.MethodPost, "/stock/purchases", input), http.StatusUnprocessableEntity, want)
	}
	apitest.Expect(t, k.tari.Send(http.MethodPost, "/stock/purchases", map[string]any{
		"date": "2026-01-01", "lines": []any{map[string]any{"ingredientId": milk.ID, "quantity": 1, "price": -1}},
	}), http.StatusUnprocessableEntity, "Minimal 0.")
	if got := k.stockOn("2026-01-31"); got.Value != 0 || got.Levels[0].Quantity != 0 {
		t.Errorf("a refused purchase was kept: %+v", got)
	}

	for _, query := range []string{"from=2026-01-31&to=2026-01-01", "from=2025-01-01&to=2026-01-02", "from=x&to=2026-01-01"} {
		apitest.Expect(t, k.tari.Send(http.MethodGet, "/stock/purchases?"+query, nil), http.StatusUnprocessableEntity, "")
	}
	apitest.Expect(t, k.tari.Send(http.MethodGet, "/stock?date=kemarin", nil), http.StatusUnprocessableEntity, "")
	apitest.Expect(t, k.tari.Send(http.MethodGet, "/ingredients/999/history?from=2026-01-01&to=2026-01-31", nil), http.StatusNotFound, "Bahan ini tidak ditemukan.")
	apitest.Expect(t, k.tari.Send(http.MethodGet, "/stock/purchases/999", nil), http.StatusNotFound, "Belanja ini tidak ditemukan.")
	apitest.Expect(t, k.tari.Send(http.MethodPut, "/stock/purchases/999/cancellation", stock.StockPurchaseCancellation{Version: 1, Reason: "x"}),
		http.StatusNotFound, "Belanja ini tidak ditemukan.")
}
