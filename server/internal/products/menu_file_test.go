package products_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/products"
)

func row(code, category, product, variant string, price int64, active bool) products.MenuRow {
	return products.MenuRow{Code: code, Category: category, Product: product, Variant: variant, Price: price, Active: active}
}

func (c cafe) importMenu(by apitest.Device, dryRun bool, rows ...products.MenuRow) apitest.Response {
	c.t.Helper()
	return by.Send(http.MethodPost, "/menu/import", products.MenuImport{Rows: rows, DryRun: dryRun})
}

// lines describes the menu, to compare it in one go.
func (c cafe) lines() []string {
	c.t.Helper()
	var lines []string
	for _, category := range c.menu() {
		for _, product := range category.Products {
			for _, one := range product.Variants {
				lines = append(lines, fmt.Sprintf("%s %s | %s | %q %d %v", one.Code, category.Name, product.Name, one.Name, one.Price, product.Active))
			}
		}
	}
	return lines
}

func code(id int64) string { return fmt.Sprintf("M-%04d", id) }

func TestImportMenu(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	tubruk := cafe.add(cafe.input("Tubruk", variant("", 12000)))
	hot, iced := latte.Variants[0], latte.Variants[1]
	before := cafe.lines()

	file := []products.MenuRow{
		// Another name and price, found by the code.
		row(strings.ToLower(hot.Code), "Kopi", "Caffè latte", "Panas", 21000, true),
		row(iced.Code, "kopi", "caffè LATTE", "Es", 0, true),
		row("", "Kopi", "Caffè latte", "Besar", 30000, true),
		// Found by its name, and no longer sold.
		row("", "Kopi", "tubruk", "", 12000, false),
		// New, in a new category.
		row("", "Teh", "Teh tarik", "Panas", 15000, true),
		row("", "Teh", "Teh tarik", "Dingin", 0, true),
		row("", "Makanan", "Roti bakar", "Cokelat", 18000, false),
	}

	answer := cafe.importMenu(cafe.dika, true, file...)
	apitest.Expect(t, answer, http.StatusOK, "")
	preview := apitest.Read[products.MenuChanges](t, answer)
	if got := cafe.lines(); !slices.Equal(got, before) {
		t.Errorf("a dry run changed the menu:\n%s", strings.Join(got, "\n"))
	}

	answer = cafe.importMenu(cafe.dika, false, file...)
	apitest.Expect(t, answer, http.StatusOK, "")
	changes := apitest.Read[products.MenuChanges](t, answer)
	if fmt.Sprint(changes) != fmt.Sprint(preview) {
		t.Errorf("saved %+v\nafter showing %+v", changes, preview)
	}
	want := products.MenuChanges{
		Products: []products.ProductChange{
			{Name: "Caffè latte", Category: "Kopi", OldName: "Latte", Active: true, Variants: []products.VariantChange{
				{Name: "Panas", OldPrice: 20000, Price: 21000},
				{Name: "Es", OldName: "Dingin", OldPrice: 22000, Price: 22000},
				{Name: "Besar", New: true, Price: 30000},
			}},
			{Name: "tubruk", Category: "Kopi", OldName: "Tubruk", Switched: true, Variants: []products.VariantChange{}},
			{Name: "Teh tarik", Category: "Teh", New: true, Active: true, Variants: []products.VariantChange{
				{Name: "Panas", New: true, Price: 15000},
				{Name: "Dingin", New: true},
			}},
			{Name: "Roti bakar", Category: "Makanan", New: true, Variants: []products.VariantChange{
				{Name: "", New: true, Price: 18000},
			}},
		},
		NewCategories: []string{"Teh"},
	}
	if fmt.Sprintf("%+v", changes) != fmt.Sprintf("%+v", want) {
		t.Errorf("changes:\n%+v\nwant:\n%+v", changes, want)
	}

	got := cafe.lines()
	latte = cafe.product("Caffè latte")
	tea := cafe.product("Teh tarik")
	bread := cafe.product("Roti bakar")
	wantLines := []string{
		code(hot.ID) + ` Kopi | Caffè latte | "Panas" 21000 true`,
		code(iced.ID) + ` Kopi | Caffè latte | "Es" 22000 true`,
		code(latte.Variants[2].ID) + ` Kopi | Caffè latte | "Besar" 30000 true`,
		code(tubruk.Variants[0].ID) + ` Kopi | tubruk | "" 12000 false`,
		code(bread.Variants[0].ID) + ` Makanan | Roti bakar | "" 18000 false`,
		code(tea.Variants[0].ID) + ` Teh | Teh tarik | "Panas" 15000 true`,
		code(tea.Variants[1].ID) + ` Teh | Teh tarik | "Dingin" 0 true`,
	}
	if !slices.Equal(got, wantLines) {
		t.Errorf("menu:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(wantLines, "\n"))
	}

	// The same file again changes nothing, and logs nothing.
	logged := len(cafe.ChangeLog("product", latte.ID))
	answer = cafe.importMenu(cafe.dika, false, file...)
	apitest.Expect(t, answer, http.StatusOK, "")
	if changes := apitest.Read[products.MenuChanges](t, answer); len(changes.Products) != 0 || changes.Unchanged != 4 {
		t.Errorf("the second time: %+v", changes)
	}
	if again := cafe.product("Caffè latte"); again.Version != latte.Version || len(cafe.ChangeLog("product", latte.ID)) != logged {
		t.Errorf("the second time changed %+v", again)
	}
	if got := cafe.ChangeLog("product", tea.ID); len(got) != 1 || !strings.Contains(got[0], "dika product.added") {
		t.Errorf("log of a new product: %q", got)
	}
}

func TestImportKeepsWhatIsNotInTheFile(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	cafe.add(cafe.input("Tubruk", variant("", 12000)))
	before := cafe.lines()

	answer := cafe.importMenu(cafe.lina, false, row(latte.Variants[1].Code, "Kopi", "Latte", "Dingin", 0, true))
	apitest.Expect(t, answer, http.StatusOK, `"unchanged":1`)
	if got := cafe.lines(); !slices.Equal(got, before) {
		t.Errorf("menu:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(before, "\n"))
	}
}

func TestImportMistakes(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	tubruk := cafe.add(cafe.input("Tubruk", variant("", 12000)))
	removed := cafe.same(latte)
	removed.Variants = removed.Variants[:1]
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, path(latte), removed), http.StatusNoContent, "")
	latte = cafe.product("Latte")
	gone := code(latte.Variants[0].ID + 1)
	before := cafe.lines()

	hot := latte.Variants[0].Code
	fine := row("", "Kopi", "Mocha", "", 25000, true)
	for name, tt := range map[string]struct {
		rows []products.MenuRow
		want string
	}{
		"no category":          {[]products.MenuRow{fine, row("", " ", "Teh", "", 0, true)}, `"name":"rows[1].category","message":"Wajib diisi."`},
		"no product":           {[]products.MenuRow{row("", "Kopi", "", "", 0, true)}, `"name":"rows[0].product","message":"Wajib diisi."`},
		"price below 100":      {[]products.MenuRow{row("", "Kopi", "Teh", "", 25, true)}, `"name":"rows[0].price","message":"Minimal 100`},
		"a code twice":         {[]products.MenuRow{row(hot, "Kopi", "Latte", "A", 0, true), row(hot, "Kopi", "Latte", "B", 0, true)}, `"name":"rows[1].code","message":"Kode ini sudah dipakai di baris lain."`},
		"unknown code":         {[]products.MenuRow{fine, row("M-9999", "Kopi", "Latte", "", 0, true)}, `"name":"rows[1].code","message":"Kode ini tidak dikenal`},
		"removed variant":      {[]products.MenuRow{row(gone, "Kopi", "Latte", "Dingin", 0, true)}, `"name":"rows[0].code","message":"Varian dengan kode ini sudah dihapus`},
		"code of another":      {[]products.MenuRow{row(hot, "Kopi", "Latte", "Panas", 0, true), row(tubruk.Variants[0].Code, "Kopi", "Latte", "Biasa", 0, true)}, `"name":"rows[1].code","message":"Kode ini milik produk lain, Tubruk."`},
		"two categories":       {[]products.MenuRow{row("", "Kopi", "Teh", "A", 0, true), row("", "Teh", "teh", "B", 0, true)}, `"name":"rows[1].category"`},
		"sold and not":         {[]products.MenuRow{row("", "Kopi", "Teh", "A", 0, true), row("", "Kopi", "Teh", "B", 0, false)}, `"name":"rows[1].active"`},
		"one product twice":    {[]products.MenuRow{row(hot, "Kopi", "Latte baru", "Panas", 0, true), row("", "Kopi", "Latte", "Panas", 0, true)}, `"name":"rows[1].product","message":"Produk ini juga ada di baris lain`},
		"name of another":      {[]products.MenuRow{row(hot, "Kopi", "tubruk", "", 0, true)}, `"name":"rows[0].product","message":"Sudah ada produk dengan nama ini`},
		"variant names twice":  {[]products.MenuRow{fine, row("", "Teh", "Teh", "Es", 0, true), row("", "Teh", "Teh", "es", 0, true)}, `"name":"rows[2].variant","message":"Nama ini sudah dipakai varian lain."`},
		"variant without name": {[]products.MenuRow{row("", "Teh", "Teh", "Es", 0, true), row("", "Teh", "Teh", "", 0, true)}, `"name":"rows[1].variant","message":"Wajib diisi."`},
		"no code for the one":  {[]products.MenuRow{row("", "Kopi", "Tubruk", "Panas", 0, true), row("", "Kopi", "Tubruk", "Dingin", 0, true)}, `"name":"rows[0].code","message":"Produk ini sudah ada di menu. Isi kode varian yang lama`},
	} {
		t.Run(name, func(t *testing.T) {
			apitest.Expect(t, cafe.importMenu(cafe.dika, false, tt.rows...), http.StatusUnprocessableEntity, tt.want)
		})
	}
	if got := cafe.lines(); !slices.Equal(got, before) {
		t.Errorf("menu:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(before, "\n"))
	}
	if got := cafe.menu(); len(got) != 3 {
		t.Errorf("a category was added: %+v", got)
	}

	// The API checks the rest.
	apitest.Expect(t, cafe.importMenu(cafe.dika, false, row("", "Kopi", "Teh", "", 20_000_000, true)), http.StatusUnprocessableEntity, `"name":"rows[0].price"`)
	apitest.Expect(t, cafe.importMenu(cafe.rafi, false, fine), http.StatusForbidden, "")
}

func TestImportPricesNeedAPermission(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	before := cafe.lines()

	apitest.Expect(t, cafe.importMenu(cafe.lina, false, row(latte.Variants[0].Code, "Kopi", "Latte", "Panas", 1000, true)), http.StatusUnprocessableEntity, `"name":"rows[0].price","message":"Kamu tidak punya akses untuk mengatur harga."`)
	apitest.Expect(t, cafe.importMenu(cafe.lina, false, row("", "Kopi", "Latte", "Besar", 30000, true)), http.StatusUnprocessableEntity, `"name":"rows[0].price"`)
	apitest.Expect(t, cafe.importMenu(cafe.lina, false, row("", "Kopi", "Mocha", "", 25000, true)), http.StatusUnprocessableEntity, `"name":"rows[0].price"`)
	if got := cafe.lines(); !slices.Equal(got, before) {
		t.Errorf("menu:\n%s", strings.Join(got, "\n"))
	}

	// The same prices, or none, are fine.
	apitest.Expect(t, cafe.importMenu(cafe.lina, false,
		row(latte.Variants[0].Code, "Kopi", "Latte", "Panas", 20000, true),
		row("", "Kopi", "Latte", "Besar", 0, true),
		row("", "Kopi", "Mocha", "", 0, true),
	), http.StatusOK, "")
	if got := len(cafe.product("Latte").Variants); got != 3 {
		t.Errorf("Latte has %d variants", got)
	}
}
