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

func categoryPath(category products.Category) string {
	return fmt.Sprintf("/categories/%d", category.ID)
}

func TestCategories(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	latte := cafe.latte()
	coffee, food := cafe.category("Kopi"), cafe.category("Makanan")
	name := func(name string) products.CategoryInput { return products.CategoryInput{Name: name} }

	apitest.Expect(t, cafe.lina.Send(http.MethodPost, "/categories", name(" Camilan ")), http.StatusNoContent, "")
	apitest.Expect(t, cafe.lina.Send(http.MethodPut, categoryPath(coffee), name("Kopi susu")), http.StatusNoContent, "")
	apitest.Expect(t, cafe.lina.Send(http.MethodDelete, categoryPath(food), nil), http.StatusNoContent, "")
	var got []string
	for _, category := range cafe.menu() {
		got = append(got, category.Name)
	}
	if want := []string{"Kopi susu", "Non-kopi", "Camilan"}; !slices.Equal(got, want) {
		t.Errorf("categories = %q, want %q", got, want)
	}

	// Products keep their category, also when the café no longer sells them.
	apitest.Expect(t, cafe.lina.Send(http.MethodPut, path(latte)+"/active", map[string]any{"active": false}), http.StatusNoContent, "")
	apitest.Expect(t, cafe.lina.Send(http.MethodDelete, categoryPath(coffee), nil), http.StatusConflict, "Masih ada produk")

	for _, send := range []struct{ method, path string }{
		{http.MethodPost, "/categories"},
		{http.MethodPut, categoryPath(coffee)},
	} {
		apitest.Expect(t, cafe.lina.Send(send.method, send.path, name(" ")), http.StatusUnprocessableEntity, "Wajib diisi.")
		apitest.Expect(t, cafe.lina.Send(send.method, send.path, name("camilan")), http.StatusUnprocessableEntity, "sudah dipakai")
	}
	apitest.Expect(t, cafe.lina.Send(http.MethodPut, categoryPath(food), name("Roti")), http.StatusNotFound, "tidak ditemukan")
	apitest.Expect(t, cafe.lina.Send(http.MethodDelete, categoryPath(food), nil), http.StatusNotFound, "tidak ditemukan")
}

func TestCategoryChangesAreLogged(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/categories", products.CategoryInput{Name: "Camilan"}), http.StatusNoContent, "")
	snacks := cafe.category("Camilan")
	for range 2 {
		apitest.Expect(t, cafe.dika.Send(http.MethodPut, categoryPath(snacks), products.CategoryInput{Name: "Roti"}), http.StatusNoContent, "")
	}
	apitest.Expect(t, cafe.dika.Send(http.MethodDelete, categoryPath(snacks), nil), http.StatusNoContent, "")

	want := []string{
		`dika category.added {"name": "Camilan"}`,
		`dika category.edited {"name": "Roti", "changes": {"name": {"to": "Roti", "from": "Camilan"}}}`,
		`dika category.deleted {"name": "Roti"}`,
	}
	if got := cafe.ChangeLog("category", snacks.ID); !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}
