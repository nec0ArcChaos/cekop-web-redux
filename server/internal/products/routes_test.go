package products_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/products"
)

// cafe has Dika, the owner, and two people with roles made for these tests:
// Rafi may do nothing in particular, and Lina manages products but not prices.
type cafe struct {
	apitest.App
	t    *testing.T
	dika apitest.Device
	rafi apitest.Device
	lina apitest.Device
}

func open(t *testing.T) cafe {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Magang', '{}'), ('Penata menu', '{products}')")
	return cafe{
		App:  app,
		t:    t,
		dika: app.LoggedIn(apitest.Username, apitest.Password),
		rafi: app.AddEmployee("Rafi", "Magang"),
		lina: app.AddEmployee("Lina", "Penata menu"),
	}
}

// menu is what everyone gets to see.
func (c cafe) menu() []products.Category {
	c.t.Helper()
	answer := c.rafi.Send(http.MethodGet, "/menu", nil)
	if strings.Contains(answer.Body, "null") {
		c.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[[]products.Category](c.t, answer)
}

func (c cafe) category(name string) products.Category {
	c.t.Helper()
	menu := c.menu()
	i := slices.IndexFunc(menu, func(one products.Category) bool { return one.Name == name })
	if i < 0 {
		c.t.Fatalf("there is no category %s: %v", name, menu)
	}
	return menu[i]
}

func (c cafe) product(name string) products.Product {
	c.t.Helper()
	for _, category := range c.menu() {
		for _, product := range category.Products {
			if product.Name == name {
				return product
			}
		}
	}
	c.t.Fatalf("there is no product %s", name)
	return products.Product{}
}

// input is a product for the category Kopi.
func (c cafe) input(name string, variants ...products.VariantInput) products.ProductInput {
	c.t.Helper()
	return products.ProductInput{Name: name, CategoryID: c.category("Kopi").ID, Variants: variants}
}

func (c cafe) add(input products.ProductInput) products.Product {
	c.t.Helper()
	apitest.Expect(c.t, c.dika.Send(http.MethodPost, "/products", input), http.StatusNoContent, "")
	return c.product(strings.TrimSpace(input.Name))
}

// latte is sold hot and iced.
func (c cafe) latte() products.Product {
	c.t.Helper()
	return c.add(c.input("Latte", variant("Panas", 20000), variant("Dingin", 22000)))
}

func variant(name string, price int64) products.VariantInput {
	return products.VariantInput{Name: name, Price: price}
}

// same returns what the form sends if nobody changes anything.
func (c cafe) same(product products.Product) products.ProductEdit {
	c.t.Helper()
	edit := products.ProductEdit{Version: product.Version, ProductInput: c.input(product.Name)}
	for _, one := range product.Variants {
		edit.Variants = append(edit.Variants, products.VariantInput{ID: one.ID, Name: one.Name, Price: one.Price})
	}
	return edit
}

func path(product products.Product) string { return fmt.Sprintf("/products/%d", product.ID) }

func (c cafe) setSoldOut(variant products.Variant, soldOut bool) apitest.Response {
	c.t.Helper()
	body := map[string]any{"soldOut": soldOut}
	return c.rafi.Send(http.MethodPut, fmt.Sprintf("/variants/%d/sold-out", variant.ID), body)
}

func TestMenu(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.add(cafe.input(" Tubruk ", variant("Tidak perlu", 12000)))
	latte := cafe.latte()
	if latte.Version == 0 || latte.Variants[0].ID == 0 {
		t.Errorf("nobody can change %+v", latte)
	}
	if code := latte.Variants[1].Code; code != fmt.Sprintf("M-%04d", latte.Variants[1].ID) {
		t.Errorf("the code is %q", code)
	}
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte)+"/active", map[string]any{"active": false}), http.StatusNoContent, "")

	var got []string
	for _, category := range cafe.menu() {
		got = append(got, category.Name)
		for _, product := range category.Products {
			got = append(got, fmt.Sprintf("- %s %v", product.Name, product.Active))
			for _, one := range product.Variants {
				got = append(got, fmt.Sprintf("  - %q %d %v", one.Name, one.Price, one.SoldOut))
			}
		}
	}
	want := []string{
		"Kopi",
		"- Latte false",
		`  - "Panas" 20000 false`,
		`  - "Dingin" 22000 false`,
		"- Tubruk true",
		`  - "" 12000 false`,
		"Non-kopi",
		"Makanan",
	}
	if !slices.Equal(got, want) {
		t.Errorf("menu:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	cafe.add(cafe.input("Tubruk", variant("", 12000)))
	elsewhere := cafe.input("Kopi susu", variant("", 15000))
	elsewhere.CategoryID = 999

	for name, tt := range map[string]struct {
		input products.ProductInput
		want  string
	}{
		"no name":                    {cafe.input("  ", variant("", 15000)), `"name":"name","message":"Wajib diisi."`},
		"name already taken":         {cafe.input("tubruk", variant("", 15000)), `"name":"name","message":"Sudah ada produk`},
		"category that is gone":      {elsewhere, `"name":"categoryId"`},
		"nothing to choose":          {cafe.input("Kopi susu", []products.VariantInput{}...), `"name":"variants"`},
		"variant without a name":     {cafe.input("Kopi susu", variant("Panas", 15000), variant(" ", 17000)), `"name":"variants[1].name","message":"Wajib diisi."`},
		"two variants with a name":   {cafe.input("Kopi susu", variant("Panas", 15000), variant("panas ", 17000)), `"name":"variants[1].name","message":"Nama ini sudah dipakai varian lain."`},
		"18 instead of 18000":        {cafe.input("Kopi susu", variant("", 18)), `"name":"variants[0].price","message":"Minimal 100."`},
		"three zeros too many":       {cafe.input("Kopi susu", variant("", 18000000)), `"name":"variants[0].price","message":"Maksimal 10000000."`},
		"a price below zero as well": {cafe.input("Kopi susu", variant("", -18000)), `"name":"variants[0].price"`},
	} {
		t.Run(name, func(t *testing.T) {
			edit := products.ProductEdit{Version: latte.Version, ProductInput: tt.input}
			apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/products", tt.input), http.StatusUnprocessableEntity, tt.want)
			apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), edit), http.StatusUnprocessableEntity, tt.want)
		})
	}
	if got := cafe.product("Latte"); !reflect.DeepEqual(got, latte) {
		t.Errorf("got %+v, want %+v", got, latte)
	}
}

func TestEditProduct(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	hot, iced := latte.Variants[0], latte.Variants[1]
	apitest.Expect(t, cafe.setSoldOut(iced, true), http.StatusNoContent, "")

	edit := products.ProductEdit{Version: latte.Version, ProductInput: products.ProductInput{
		Name:       "Kopi latte",
		CategoryID: cafe.category("Non-kopi").ID,
		Variants:   []products.VariantInput{{ID: iced.ID, Name: " Es ", Price: 23000}, variant("Es besar", 28000)},
	}}
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), edit), http.StatusNoContent, "")

	got := cafe.category("Non-kopi").Products[0]
	want := products.Product{ID: latte.ID, Version: latte.Version + 1, Name: "Kopi latte", Active: true, Variants: []products.Variant{
		{ID: iced.ID, Code: iced.Code, Name: "Es", Price: 23000, SoldOut: true},
		{ID: got.Variants[1].ID, Code: got.Variants[1].Code, Name: "Es besar", Price: 28000},
	}}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
	apitest.Expect(t, cafe.setSoldOut(hot, true), http.StatusNotFound, "sudah dihapus")

	// The one that was removed stays in the database, with what it was.
	var kept string
	err := cafe.DB.QueryRow(t.Context(), "SELECT name FROM product_variants WHERE id = $1 AND NOT active", hot.ID).Scan(&kept)
	if err != nil || kept != "Panas" {
		t.Errorf("the removed variant is now %q: %v", kept, err)
	}

	// Two names can trade places, and one that was removed can come back.
	swap := cafe.same(got)
	swap.Variants[0].Name, swap.Variants[1].Name = "Es besar", "Es"
	swap.Variants = append(swap.Variants, variant("Panas", 20000))
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), swap), http.StatusNoContent, "")
	var names []string
	for _, one := range cafe.product("Kopi latte").Variants {
		names = append(names, one.Name)
	}
	if want := []string{"Es besar", "Es", "Panas"}; !slices.Equal(names, want) {
		t.Errorf("variants = %q, want %q", names, want)
	}

	missing := products.Product{ID: 999}
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(missing), swap), http.StatusNotFound, "tidak ditemukan")
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(missing)+"/active", map[string]any{"active": true}), http.StatusNotFound, "tidak ditemukan")
}

func TestOnlyOneOfThreeEditsIsSaved(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	edit := cafe.same(latte)
	edit.Variants = append(edit.Variants, variant("Besar", 30000))

	saved := 0
	for _, answer := range cafe.AtOnce("products", func() apitest.Response {
		return cafe.dika.Send(http.MethodPut, path(latte), edit)
	}) {
		if answer.Status == http.StatusNoContent {
			saved++
		} else {
			apitest.Expect(t, answer, http.StatusConflict, "diubah orang lain")
		}
	}
	if got := len(cafe.product("Latte").Variants); saved != 1 || got != 3 {
		t.Errorf("%d edits were saved, and there are %d variants", saved, got)
	}
}

func TestSomeoneElseWasFirst(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte, tubruk := cafe.latte(), cafe.add(cafe.input("Tubruk", variant("", 12000)))

	more := cafe.same(latte)
	more.Variants = append(more.Variants, variant("Besar", 30000))
	// Nothing that someone fills in on the form.
	apitest.Expect(t, cafe.lina.Send(http.MethodPut, path(latte)+"/active", map[string]any{"active": false}), http.StatusNoContent, "")
	apitest.Expect(t, cafe.setSoldOut(latte.Variants[0], true), http.StatusNoContent, "")
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), more), http.StatusNoContent, "")
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), cafe.same(latte)), http.StatusConflict, "diubah orang lain")
	if got := len(cafe.product("Latte").Variants); got != 3 {
		t.Errorf("there are %d variants left", got)
	}

	// A variant only belongs to its own product, and is there only once.
	for _, id := range []int64{latte.Variants[0].ID, tubruk.Variants[0].ID, 999} {
		edit := cafe.same(tubruk)
		edit.Variants = append(edit.Variants, products.VariantInput{ID: id, Name: "Dingin"})
		edit.Variants[0].Name = "Panas"
		apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(tubruk), edit), http.StatusConflict, "diubah orang lain")
	}
	if got := cafe.product("Tubruk"); !reflect.DeepEqual(got, tubruk) {
		t.Errorf("got %+v, want %+v", got, tubruk)
	}
}

func TestPricesNeedAPermission(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()

	apitest.Expect(t, cafe.lina.Send(http.MethodPost, "/products", cafe.input("Mocha", variant("", 25000))), http.StatusForbidden, "mengatur harga")
	cheap := cafe.same(latte)
	cheap.Name, cheap.Variants[1].Price = "Latte murah", 1000
	apitest.Expect(t, cafe.lina.Send(http.MethodPut, path(latte), cheap), http.StatusForbidden, "mengatur harga")
	if got := cafe.product("Latte"); !reflect.DeepEqual(got, latte) {
		t.Errorf("got %+v, want %+v", got, latte)
	}

	// Everything else works, and then someone else can set the price.
	apitest.Expect(t, cafe.lina.Send(http.MethodPost, "/products", cafe.input("Mocha", variant("", 0))), http.StatusNoContent, "")
	edit := cafe.same(latte)
	edit.Name = "Caffè latte"
	edit.Variants[0].Price = 0 // left out
	edit.Variants = append(edit.Variants, variant("Besar", 0))
	apitest.Expect(t, cafe.lina.Send(http.MethodPut, path(latte), edit), http.StatusNoContent, "")
	var prices []int64
	for _, one := range cafe.product("Caffè latte").Variants {
		prices = append(prices, one.Price)
	}
	if want := []int64{20000, 22000, 0}; !slices.Equal(prices, want) {
		t.Errorf("prices = %v, want %v", prices, want)
	}
	if got := cafe.product("Mocha").Variants[0].Price; got != 0 {
		t.Errorf("the price is %d before anyone set it", got)
	}
}

func TestSoldOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	for _, soldOut := range []bool{true, true, false} {
		apitest.Expect(t, cafe.setSoldOut(latte.Variants[1], soldOut), http.StatusNoContent, "")
		got := cafe.product("Latte").Variants
		if got[0].SoldOut || got[1].SoldOut != soldOut {
			t.Errorf("got %+v after %v", got, soldOut)
		}
	}
}

func TestProductChangesAreLogged(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	same := cafe.same(latte)
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), same), http.StatusNoContent, "")
	latte = cafe.product("Latte")

	edit := products.ProductEdit{Version: latte.Version, ProductInput: products.ProductInput{
		Name:       "Kopi latte",
		CategoryID: cafe.category("Non-kopi").ID,
		Variants:   []products.VariantInput{{ID: latte.Variants[1].ID, Name: "Es", Price: 23000}, variant("Es besar", 28000)},
	}}
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), edit), http.StatusNoContent, "")
	for _, soldOut := range []bool{true, true, false} {
		apitest.Expect(t, cafe.setSoldOut(latte.Variants[1], soldOut), http.StatusNoContent, "")
	}
	for _, active := range []bool{false, false, true} {
		apitest.Expect(t, cafe.lina.Send(http.MethodPut, path(latte)+"/active", map[string]any{"active": active}), http.StatusNoContent, "")
	}

	want := []string{
		`dika product.added {"name": "Latte", "category": "Kopi", "variants": [{"name": "Panas", "price": 20000}, {"name": "Dingin", "price": 22000}]}`,
		`dika product.edited {"name": "Kopi latte", "changes": {"name": {"to": "Kopi latte", "from": "Latte"}, "category": {"to": "Non-kopi", "from": "Kopi"}, "variants": {"to": ["Es", "Es besar"], "from": ["Panas", "Dingin"]}}}`,
		`dika product.price_changed {"to": 23000, "from": 22000, "name": "Kopi latte", "variant": "Es"}`,
		`dika product.price_changed {"to": 28000, "from": 0, "name": "Kopi latte", "variant": "Es besar"}`,
		`rafi product.sold_out {"name": "Kopi latte", "variant": "Es"}`,
		`rafi product.available {"name": "Kopi latte", "variant": "Es"}`,
		`lina product.switched_off {"name": "Kopi latte"}`,
		`lina product.switched_on {"name": "Kopi latte"}`,
	}
	if got := cafe.ChangeLog("product", latte.ID); !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}
