package reservations_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/reservations"
)

func (c cafe) bartenders() []reservations.Bartender {
	c.t.Helper()
	return apitest.Read[[]reservations.Bartender](c.t, c.dika.Send(http.MethodGet, "/bartenders", nil))
}

func (c cafe) bartenderNamed(name string) reservations.Bartender {
	c.t.Helper()
	all := c.bartenders()
	i := slices.IndexFunc(all, func(one reservations.Bartender) bool { return one.Name == name })
	if i < 0 {
		c.t.Fatalf("there is no %s: %v", name, all)
	}
	return all[i]
}

func TestBartenders(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	add := func(name string) apitest.Response {
		return cafe.dika.Send(http.MethodPost, "/bartenders", map[string]any{"name": name})
	}
	edit := func(id int64, name string, active bool) apitest.Response {
		body := map[string]any{"name": name, "active": active}
		return cafe.dika.Send(http.MethodPut, fmt.Sprintf("/bartenders/%d", id), body)
	}

	apitest.Expect(t, add("  Bayu  "), http.StatusCreated, "")
	apitest.Expect(t, add("sari"), http.StatusUnprocessableEntity, "Sudah ada bartender dengan nama ini")
	apitest.Expect(t, add(" "), http.StatusUnprocessableEntity, "Wajib diisi")
	bayu := cafe.bartenderNamed("Bayu")

	// Whoever left stays on the list, but can no longer be chosen.
	sari := cafe.bartenderNamed("Sari")
	apitest.Expect(t, edit(sari.ID, "Sari", false), http.StatusNoContent, "")
	apitest.Expect(t, add("Sari"), http.StatusCreated, "")
	apitest.Expect(t, edit(sari.ID, "Sari", true), http.StatusUnprocessableEntity, "Sudah ada bartender dengan nama ini")
	apitest.Expect(t, edit(sari.ID, "Sari Lama", false), http.StatusNoContent, "")
	apitest.Expect(t, edit(bayu.ID, "Bayu Aji", true), http.StatusNoContent, "")
	apitest.Expect(t, edit(999, "Budi", true), http.StatusNotFound, "tidak ditemukan")

	var names []string
	for _, one := range cafe.bartenders() {
		names = append(names, one.Name)
	}
	if want := []string{"Bayu Aji", "Dika", "Sari", "Sari Lama"}; !slices.Equal(names, want) {
		t.Errorf("the list is %v, want %v", names, want)
	}
	var chosen []string
	for _, one := range cafe.options().Bartenders {
		chosen = append(chosen, one.Name)
	}
	if want := []string{"Bayu Aji", "Dika", "Sari"}; !slices.Equal(chosen, want) {
		t.Errorf("can choose %v, want %v", chosen, want)
	}

	// Bartenders can see the list in the form, but not change it.
	apitest.Expect(t, cafe.sari.Send(http.MethodGet, "/bartenders", nil), http.StatusForbidden, "")
	apitest.Expect(t, cafe.sari.Send(http.MethodPost, "/bartenders", map[string]any{"name": "Rudi"}), http.StatusForbidden, "")

	got := cafe.ChangeLog("bartender", sari.ID)
	want := []string{
		`dika bartender.edited {"name": "Sari", "changes": {"active": {"to": false, "from": true}}}`,
		`dika bartender.edited {"name": "Sari Lama", "changes": {"name": {"to": "Sari Lama", "from": "Sari"}}}`,
	}
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
	if got := cafe.ChangeLog("bartender", bayu.ID); len(got) != 2 || got[0] != `dika bartender.added {"name": "Bayu"}` {
		t.Errorf("log of Bayu: %v", got)
	}
}
