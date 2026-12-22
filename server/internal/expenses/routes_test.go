package expenses_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/expenses"
	"ceritakopi/server/internal/platform/wib"
)

// office has Dika, the owner, Fajar, who takes care of the money, and Sari, who
// only does the reservations.
type office struct {
	apitest.App
	t     *testing.T
	dika  apitest.Device
	fajar apitest.Device
	sari  apitest.Device
}

func open(t *testing.T) office {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Keuangan', '{finance}'), ('Reservasi', '{reservations}')")
	return office{
		App:   app,
		t:     t,
		dika:  app.LoggedIn(apitest.Username, apitest.Password),
		fajar: app.AddEmployee("Fajar", "Keuangan"),
		sari:  app.AddEmployee("Sari", "Reservasi"),
	}
}

func (o office) categories() []expenses.ExpenseCategory {
	o.t.Helper()
	return apitest.Read[[]expenses.ExpenseCategory](o.t, o.fajar.Send(http.MethodGet, "/expense-categories", nil))
}

// category returns the ID of a category by its name.
func (o office) category(name string) int64 {
	o.t.Helper()
	for _, category := range o.categories() {
		if category.Name == name {
			return category.ID
		}
	}
	o.t.Fatalf("there is no category %s", name)
	return 0
}

func (o office) tryAdd(input expenses.ExpenseInput) apitest.Response {
	o.t.Helper()
	return o.fajar.Send(http.MethodPost, "/expenses", input)
}

func (o office) add(input expenses.ExpenseInput) expenses.Expense {
	o.t.Helper()
	response := o.tryAdd(input)
	apitest.Expect(o.t, response, http.StatusCreated, "")
	return apitest.Read[expenses.Expense](o.t, response)
}

func (o office) list(from, to string) []expenses.Expense {
	o.t.Helper()
	return apitest.Read[[]expenses.Expense](o.t, o.fajar.Send(http.MethodGet, "/expenses?from="+from+"&to="+to, nil))
}

func (o office) tryCancel(expense expenses.Expense, reason string) apitest.Response {
	o.t.Helper()
	return o.fajar.Send(http.MethodPut, fmt.Sprintf("/expenses/%d/cancellation", expense.ID), expenses.ExpenseCancellation{Version: expense.Version, Reason: reason})
}

func (o office) tryImport(dryRun bool, rows ...expenses.ExpenseRow) apitest.Response {
	o.t.Helper()
	return o.fajar.Send(http.MethodPost, "/expenses/import", expenses.ExpenseImport{Rows: rows, DryRun: dryRun})
}

func (o office) importRows(dryRun bool, rows ...expenses.ExpenseRow) expenses.ImportedExpenses {
	o.t.Helper()
	response := o.tryImport(dryRun, rows...)
	apitest.Expect(o.t, response, http.StatusOK, "")
	return apitest.Read[expenses.ImportedExpenses](o.t, response)
}

// actions returns what the change log has about a subject, without who did it
// and the details.
func (o office) actions(kind string, id int64) []string {
	o.t.Helper()
	var actions []string
	for _, entry := range o.ChangeLog(kind, id) {
		fields := strings.Fields(entry)
		actions = append(actions, fields[1])
	}
	return actions
}

func names(categories []expenses.ExpenseCategory) []string {
	var names []string
	for _, category := range categories {
		names = append(names, category.Name)
	}
	return names
}

func TestCategoriesToStartWith(t *testing.T) {
	t.Parallel()
	office := open(t)
	got := names(office.categories())
	want := []string{"Air", "Bahan baku", "Gaji", "Lainnya", "Listrik", "Sewa"}
	if !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestAddRenameAndDeleteCategories(t *testing.T) {
	t.Parallel()
	office := open(t)
	response := office.fajar.Send(http.MethodPost, "/expense-categories", expenses.ExpenseCategoryInput{Name: "  Gas \t elpiji "})
	apitest.Expect(t, response, http.StatusCreated, "")
	gas := apitest.Read[expenses.ExpenseCategory](t, response)
	if gas.Name != "Gas elpiji" {
		t.Errorf("added %q", gas.Name)
	}

	apitest.Expect(t, office.fajar.Send(http.MethodPost, "/expense-categories", expenses.ExpenseCategoryInput{Name: "GAS ELPIJI"}), http.StatusUnprocessableEntity, "Sudah ada kategori")
	apitest.Expect(t, office.fajar.Send(http.MethodPost, "/expense-categories", expenses.ExpenseCategoryInput{Name: " "}), http.StatusUnprocessableEntity, "Wajib diisi")

	rename := func(id int64, name string) apitest.Response {
		return office.fajar.Send(http.MethodPut, fmt.Sprintf("/expense-categories/%d", id), expenses.ExpenseCategoryInput{Name: name})
	}
	apitest.Expect(t, rename(gas.ID, "Gas"), http.StatusNoContent, "")
	apitest.Expect(t, rename(gas.ID, "gas"), http.StatusNoContent, "")
	apitest.Expect(t, rename(gas.ID, "air"), http.StatusUnprocessableEntity, "Sudah ada kategori")
	apitest.Expect(t, rename(9999, "Bensin"), http.StatusNotFound, "")
	if !slices.Contains(names(office.categories()), "gas") {
		t.Errorf("not renamed: %v", names(office.categories()))
	}

	delete := func(id int64) apitest.Response {
		return office.fajar.Send(http.MethodDelete, fmt.Sprintf("/expense-categories/%d", id), nil)
	}
	water := office.category("Air")
	expense := office.add(expenses.ExpenseInput{Date: "2026-11-03", Unit: expenses.Cafe, CategoryID: water, Amount: 150000})
	apitest.Expect(t, office.tryCancel(expense, "Salah catat"), http.StatusOK, "")
	apitest.Expect(t, delete(water), http.StatusConflict, "sudah dipakai")
	apitest.Expect(t, delete(gas.ID), http.StatusNoContent, "")
	apitest.Expect(t, delete(gas.ID), http.StatusNotFound, "")
	if slices.Contains(names(office.categories()), "gas") {
		t.Error("gas was not deleted")
	}

	want := []string{"expense_category.added", "expense_category.renamed", "expense_category.renamed", "expense_category.deleted"}
	if got := office.actions("expense_category", gas.ID); !slices.Equal(got, want) {
		t.Errorf("change log %v, want %v", got, want)
	}
}

func TestAddAndListExpenses(t *testing.T) {
	t.Parallel()
	office := open(t)
	milk := office.add(expenses.ExpenseInput{
		Date:        "2026-11-03",
		Unit:        expenses.Cafe,
		CategoryID:  office.category("Bahan baku"),
		Description: " Susu\n10 liter ",
		Amount:      180000,
	})
	if milk.Description != "Susu 10 liter" || milk.Category != "Bahan baku" || milk.AddedBy != "Fajar" || milk.Cancelled != nil {
		t.Errorf("added %+v", milk)
	}
	office.add(expenses.ExpenseInput{Date: "2026-11-30", Unit: expenses.Reservations, CategoryID: office.category("Gaji"), Amount: 500000})
	office.add(expenses.ExpenseInput{Date: "2026-12-01", Unit: expenses.Cafe, CategoryID: office.category("Sewa"), Amount: 3000000})

	got := office.list("2026-11-01", "2026-11-30")
	if len(got) != 2 || got[0].Date != "2026-11-30" || got[0].Unit != expenses.Reservations || got[1].ID != milk.ID {
		t.Errorf("November has %+v", got)
	}
	apitest.Expect(t, office.fajar.Send(http.MethodGet, fmt.Sprintf("/expenses/%d", milk.ID), nil), http.StatusOK, "Susu 10 liter")
	apitest.Expect(t, office.fajar.Send(http.MethodGet, "/expenses/9999", nil), http.StatusNotFound, "")
	apitest.Expect(t, office.fajar.Send(http.MethodGet, "/expenses?from=2025-01-01&to=2026-01-02", nil), http.StatusUnprocessableEntity, "satu tahun")
	apitest.Expect(t, office.fajar.Send(http.MethodGet, "/expenses?from=2026-12-01&to=2026-11-01", nil), http.StatusUnprocessableEntity, "satu tahun")

	if got := office.actions("expense", milk.ID); !slices.Equal(got, []string{"expense.added"}) {
		t.Errorf("change log %v", got)
	}
}

func TestExpensesThatCannotBeRight(t *testing.T) {
	t.Parallel()
	office := open(t)
	water := office.category("Air")
	tomorrow := wib.Date(time.Now().AddDate(0, 0, 1))
	for _, c := range []struct {
		input expenses.ExpenseInput
		text  string
	}{
		{expenses.ExpenseInput{Date: tomorrow, Unit: expenses.Cafe, CategoryID: water, Amount: 1000}, "belum tiba"},
		{expenses.ExpenseInput{Date: "2016-11-03", Unit: expenses.Cafe, CategoryID: water, Amount: 1000}, "tahunnya"},
		{expenses.ExpenseInput{Date: "3/11/2026", Unit: expenses.Cafe, CategoryID: water, Amount: 1000}, "date"},
		{expenses.ExpenseInput{Date: "2026-11-03", Unit: expenses.Cafe, CategoryID: 9999, Amount: 1000}, "Pilih kategorinya"},
		{expenses.ExpenseInput{Date: "2026-11-03", Unit: "kitchen", CategoryID: water, Amount: 1000}, "unit"},
		{expenses.ExpenseInput{Date: "2026-11-03", Unit: expenses.Cafe, CategoryID: water, Amount: 0}, "amount"},
	} {
		apitest.Expect(t, office.tryAdd(c.input), http.StatusUnprocessableEntity, c.text)
	}
	if got := office.list("2016-01-01", "2016-12-31"); len(got) != 0 {
		t.Errorf("saved %+v", got)
	}
}

func TestCancelAnExpense(t *testing.T) {
	t.Parallel()
	office := open(t)
	expense := office.add(expenses.ExpenseInput{Date: "2026-11-03", Unit: expenses.Cafe, CategoryID: office.category("Listrik"), Amount: 400000})

	apitest.Expect(t, office.tryCancel(expense, "  "), http.StatusUnprocessableEntity, "Wajib diisi")
	stale := expense
	stale.Version--
	apitest.Expect(t, office.tryCancel(stale, "Salah catat"), http.StatusConflict, "baru saja diubah")

	response := office.tryCancel(expense, "Salah\tcatat")
	apitest.Expect(t, response, http.StatusOK, "")
	cancelled := apitest.Read[expenses.Expense](t, response)
	if cancelled.Cancelled == nil || cancelled.Cancelled.Reason != "Salah catat" || cancelled.Cancelled.By != "Fajar" || cancelled.Version != expense.Version+1 {
		t.Errorf("cancelled %+v", cancelled)
	}
	apitest.Expect(t, office.tryCancel(cancelled, "Lagi"), http.StatusConflict, "sudah dibatalkan")
	apitest.Expect(t, office.fajar.Send(http.MethodPut, "/expenses/9999/cancellation", expenses.ExpenseCancellation{Version: 1, Reason: "Salah"}), http.StatusNotFound, "")

	if got := office.list("2026-11-01", "2026-11-30"); len(got) != 1 || got[0].Cancelled == nil {
		t.Errorf("the cancelled expense is not kept: %+v", got)
	}
	want := []string{"expense.added", "expense.cancelled"}
	if got := office.actions("expense", expense.ID); !slices.Equal(got, want) {
		t.Errorf("change log %v, want %v", got, want)
	}
}

func TestImportExpenses(t *testing.T) {
	t.Parallel()
	office := open(t)
	rows := []expenses.ExpenseRow{
		{Date: "2026-11-03", Unit: expenses.Cafe, Category: "bahan baku", Description: "Susu", Amount: 180000},
		{Date: "2026-11-03", Unit: expenses.Cafe, Category: "bahan baku", Description: "Susu", Amount: 180000},
		{Date: "2026-11-05", Unit: expenses.Reservations, Category: " Gas ", Amount: 25000},
		{Date: "2026-11-05", Unit: expenses.Cafe, Category: "GAS", Amount: 25000},
	}

	preview := office.importRows(true, rows...)
	if preview.Added != 4 || preview.Total != 410000 || len(preview.Skipped) != 0 || !slices.Equal(preview.NewCategories, []string{"Gas"}) {
		t.Errorf("preview %+v", preview)
	}
	if got := office.list("2026-11-01", "2026-11-30"); len(got) != 0 || slices.Contains(names(office.categories()), "Gas") {
		t.Errorf("the preview saved something: %+v", got)
	}

	if imported := office.importRows(false, rows...); imported.Added != 4 {
		t.Errorf("imported %+v", imported)
	}
	got := office.list("2026-11-01", "2026-11-30")
	if len(got) != 4 || got[0].Category != "Gas" || got[3].Category != "Bahan baku" {
		t.Errorf("saved %+v", got)
	}
	if !slices.Equal(office.actions("expense", got[0].ID), []string{"expense.added"}) {
		t.Errorf("change log %v", office.ChangeLog("expense", got[0].ID))
	}

	// The same file again, with one more row of milk, and one of the gas
	// expenses cancelled.
	apitest.Expect(t, office.tryCancel(got[0], "Dobel"), http.StatusOK, "")
	again := office.importRows(false, append(rows, rows[0])...)
	if again.Added != 2 || again.Total != 205000 || !slices.Equal(again.Skipped, []int{0, 1, 2}) || len(again.NewCategories) != 0 {
		t.Errorf("imported again %+v", again)
	}
	if got := office.list("2026-11-01", "2026-11-30"); len(got) != 6 {
		t.Errorf("after the second time %d expenses", len(got))
	}
}

func TestImportFileWithMistakes(t *testing.T) {
	t.Parallel()
	office := open(t)
	good := expenses.ExpenseRow{Date: "2026-11-03", Unit: expenses.Cafe, Category: "Air", Amount: 1000}
	for _, c := range []struct {
		row  expenses.ExpenseRow
		text string
	}{
		{expenses.ExpenseRow{Date: "2026-13-03", Unit: expenses.Cafe, Category: "Air", Amount: 1000}, `"name":"rows[1].date"`},
		{expenses.ExpenseRow{Date: "2026-11-03", Unit: expenses.Cafe, Category: "\t", Amount: 1000}, `"name":"rows[1].category"`},
		{expenses.ExpenseRow{Date: "2026-11-03", Unit: expenses.Cafe, Category: "Air", Amount: -5}, "rows[1].amount"},
	} {
		apitest.Expect(t, office.tryImport(false, good, c.row), http.StatusUnprocessableEntity, c.text)
	}
	apitest.Expect(t, office.tryImport(false), http.StatusUnprocessableEntity, "")
	if got := office.list("2026-11-01", "2026-11-30"); len(got) != 0 {
		t.Errorf("saved %+v", got)
	}
}

func TestSameFileAtOnce(t *testing.T) {
	t.Parallel()
	office := open(t)
	rows := []expenses.ExpenseRow{{Date: "2026-11-03", Unit: expenses.Cafe, Category: "Es batu", Amount: 20000}}
	for _, response := range office.AtOnce("expenses", func() apitest.Response { return office.tryImport(false, rows...) }) {
		apitest.Expect(t, response, http.StatusOK, "")
	}
	if got := office.list("2026-11-01", "2026-11-30"); len(got) != 1 {
		t.Errorf("imported %d times", len(got))
	}
	if !slices.Contains(names(office.categories()), "Es batu") {
		t.Error("the category is missing")
	}
}

func TestOnlyFinance(t *testing.T) {
	t.Parallel()
	office := open(t)
	expense := office.add(expenses.ExpenseInput{Date: "2026-11-03", Unit: expenses.Cafe, CategoryID: office.category("Air"), Amount: 1000})
	path := fmt.Sprintf("/expenses/%d", expense.ID)
	for _, request := range []struct{ method, path string }{
		{http.MethodGet, "/expenses?from=2026-11-01&to=2026-11-30"},
		{http.MethodPost, "/expenses"},
		{http.MethodPost, "/expenses/import"},
		{http.MethodGet, path},
		{http.MethodPut, path + "/cancellation"},
		{http.MethodGet, "/expense-categories"},
		{http.MethodPost, "/expense-categories"},
		{http.MethodPut, "/expense-categories/1"},
		{http.MethodDelete, "/expense-categories/1"},
	} {
		apitest.Expect(t, office.sari.Send(request.method, request.path, nil), http.StatusForbidden, "")
		apitest.Expect(t, office.Device().Send(request.method, request.path, nil), http.StatusUnauthorized, "")
	}
	apitest.Expect(t, office.dika.Send(http.MethodGet, path, nil), http.StatusOK, "")
}
