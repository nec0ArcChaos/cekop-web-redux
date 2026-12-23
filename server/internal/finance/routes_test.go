package finance_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/expenses"
	"ceritakopi/server/internal/finance"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/sales"
)

// office has Dika, the owner, Fajar, who takes care of the money, and Sari, who
// only does the reservations. The menu has Latte at Rp20.000.
type office struct {
	apitest.App
	t     *testing.T
	dika  apitest.Device
	fajar apitest.Device
	sari  apitest.Device
	latte string
}

func open(t *testing.T) office {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Keuangan', '{finance}'), ('Reservasi', '{reservations}')")
	app.Exec("INSERT INTO bartenders (name) VALUES ('Rudi')")
	o := office{
		App:   app,
		t:     t,
		dika:  app.LoggedIn(apitest.Username, apitest.Password),
		fajar: app.AddEmployee("Fajar", "Keuangan"),
		sari:  app.AddEmployee("Sari", "Reservasi"),
	}
	menu := apitest.Read[[]products.Category](t, o.dika.Send(http.MethodGet, "/menu", nil))
	latte := products.ProductInput{Name: "Latte", CategoryID: menu[0].ID, Variants: []products.VariantInput{{Price: 20000}}}
	apitest.Expect(t, o.dika.Send(http.MethodPost, "/products", latte), http.StatusNoContent, "")
	menu = apitest.Read[[]products.Category](t, o.dika.Send(http.MethodGet, "/menu", nil))
	o.latte = menu[0].Products[0].Variants[0].Code
	return o
}

// sold imports a day on which this many lattes were sold, filled in by hand.
func (o office) sold(date string, lattes int32) {
	o.t.Helper()
	file := sales.SalesFile{
		Date:   date,
		Orders: lattes,
		Total:  20000 * int64(lattes),
		Cash:   20000 * int64(lattes),
		Items:  []sales.FileItem{{Code: o.latte, Price: 20000, Quantity: lattes}},
	}
	apitest.Expect(o.t, o.dika.Send(http.MethodPost, "/sales/import", sales.SalesImport{Days: []sales.SalesFile{file}}), http.StatusOK, "")
}

// paid adds a reservation that was paid at a moment in the café.
func (o office) paid(date, at string, price int64) {
	o.t.Helper()
	moment, err := wib.At(date, at)
	if err != nil {
		o.t.Fatal(err)
	}
	o.Exec(`
		INSERT INTO reservations (status, starts_at, ends_at, name, whatsapp, address, story,
			bartender_id, price, paid_at, paid_by, payment)
		VALUES ('done', $1::timestamptz, $1::timestamptz + interval '3 hours', 'Rina', '', '', '',
			(SELECT id FROM bartenders), $2, $1::timestamptz, (SELECT id FROM employees WHERE username = 'dika'), 'cash')`,
		moment, price)
}

func (o office) spent(date string, unit expenses.Unit, category string, amount int64) expenses.Expense {
	o.t.Helper()
	var id int64
	for _, c := range apitest.Read[[]expenses.ExpenseCategory](o.t, o.dika.Send(http.MethodGet, "/expense-categories", nil)) {
		if c.Name == category {
			id = c.ID
		}
	}
	response := o.dika.Send(http.MethodPost, "/expenses", expenses.ExpenseInput{Date: date, Unit: unit, CategoryID: id, Amount: amount})
	apitest.Expect(o.t, response, http.StatusCreated, "")
	return apitest.Read[expenses.Expense](o.t, response)
}

func (o office) tryOverview(by apitest.Device, from, to, step string) apitest.Response {
	o.t.Helper()
	return by.Send(http.MethodGet, fmt.Sprintf("/finance?from=%s&to=%s&step=%s", from, to, step), nil)
}

func (o office) overview(from, to, step string) finance.Finance {
	o.t.Helper()
	response := o.tryOverview(o.fajar, from, to, step)
	apitest.Expect(o.t, response, http.StatusOK, "")
	return apitest.Read[finance.Finance](o.t, response)
}

func totals(income, expenses int64) finance.FinanceTotals {
	return finance.FinanceTotals{Income: income, Expenses: expenses, Profit: income - expenses}
}

// week is the first week of November 2026. The café was closed on the 4th.
func week(t *testing.T) office {
	t.Helper()
	o := open(t)
	o.Exec("INSERT INTO closings (first_day, last_day, reason) VALUES ('2026-11-04', '2026-11-04', 'Libur')")
	o.sold("2026-11-02", 10)
	o.sold("2026-11-05", 5)
	o.paid("2026-11-05", "23:30", 75000)
	// Just after midnight in the café, which is still the 5th in UTC.
	o.paid("2026-11-06", "00:00", 100000)
	o.spent("2026-11-02", expenses.Cafe, "Bahan baku", 180000)
	o.spent("2026-11-06", expenses.Reservations, "Gaji", 50000)
	wrong := o.spent("2026-11-06", expenses.Cafe, "Listrik", 999000)
	apitest.Expect(t, o.dika.Send(http.MethodPut, fmt.Sprintf("/expenses/%d/cancellation", wrong.ID), expenses.ExpenseCancellation{Version: wrong.Version, Reason: "Salah"}), http.StatusOK, "")
	return o
}

func TestOverviewByDay(t *testing.T) {
	t.Parallel()
	o := week(t)
	got := o.overview("2026-11-01", "2026-11-07", "day")

	if got.Cafe != totals(300000, 180000) || got.Reservations != totals(175000, 50000) || got.Total != totals(475000, 230000) {
		t.Errorf("totals %+v %+v %+v", got.Cafe, got.Reservations, got.Total)
	}
	if got.PaidReservations != 2 {
		t.Errorf("%d paid reservations", got.PaidReservations)
	}
	// The 1st is before the first import, and the 4th the café was closed.
	if want := []string{"2026-11-03", "2026-11-06", "2026-11-07"}; !slices.Equal(got.Missing, want) {
		t.Errorf("missing %v, want %v", got.Missing, want)
	}
	if len(got.Periods) != 7 {
		t.Fatalf("%d periods", len(got.Periods))
	}
	fifth, sixth := got.Periods[4], got.Periods[5]
	if fifth.First != "2026-11-05" || fifth.Last != "2026-11-05" || fifth.Cafe != totals(100000, 0) || fifth.Reservations != totals(75000, 0) || fifth.Recorded != 1 {
		t.Errorf("the 5th %+v", fifth)
	}
	if sixth.Reservations != totals(100000, 50000) || sixth.Total != totals(100000, 50000) || sixth.Missing != 1 || sixth.PaidReservations != 1 {
		t.Errorf("the 6th %+v", sixth)
	}
	if !got.Periods[3].Closed || got.Periods[3].Missing != 0 {
		t.Errorf("the 4th %+v", got.Periods[3])
	}

	want := []finance.ExpenseTotal{
		{Category: "Bahan baku", Cafe: 180000, Total: 180000},
		{Category: "Gaji", Reservations: 50000, Total: 50000},
	}
	if !reflect.DeepEqual(got.Categories, want) {
		t.Errorf("categories %+v", got.Categories)
	}
}

func TestOverviewOfOneDay(t *testing.T) {
	t.Parallel()
	o := week(t)
	got := o.overview("2026-11-02", "2026-11-02", "day")
	if len(got.Periods) != 1 || got.Total != totals(200000, 180000) || got.Total.Profit != 20000 || len(got.Missing) != 0 {
		t.Errorf("the 2nd %+v", got)
	}
}

func TestOverviewByMonth(t *testing.T) {
	t.Parallel()
	o := week(t)
	o.spent("2026-10-20", expenses.Cafe, "Sewa", 3000000)
	got := o.overview("2026-10-15", "2026-11-30", "month")

	if len(got.Periods) != 2 {
		t.Fatalf("periods %+v", got.Periods)
	}
	october, november := got.Periods[0], got.Periods[1]
	if october.First != "2026-10-15" || october.Last != "2026-10-31" || october.Total != totals(0, 3000000) || october.Total.Profit != -3000000 {
		t.Errorf("October %+v", october)
	}
	if november.First != "2026-11-01" || november.Last != "2026-11-30" || november.Total != totals(475000, 230000) || november.Recorded != 2 {
		t.Errorf("November %+v", november)
	}
	if got.Total.Profit != 475000-3230000 || got.Categories[0].Category != "Sewa" {
		t.Errorf("total %+v, categories %+v", got.Total, got.Categories)
	}
}

func TestNothingYet(t *testing.T) {
	t.Parallel()
	o := open(t)
	got := o.overview("2026-11-01", "2026-11-30", "day")
	if got.Total != totals(0, 0) || len(got.Missing) != 0 || len(got.Categories) != 0 || len(got.Periods) != 30 {
		t.Errorf("empty %+v", got)
	}
}

func TestOverviewsThatCannotBe(t *testing.T) {
	t.Parallel()
	o := open(t)
	tomorrow := wib.Date(time.Now().AddDate(0, 0, 1))
	apitest.Expect(t, o.tryOverview(o.fajar, "2026-11-01", tomorrow, "day"), http.StatusUnprocessableEntity, "belum tiba")
	apitest.Expect(t, o.tryOverview(o.fajar, "2025-01-01", "2026-01-02", "month"), http.StatusUnprocessableEntity, "setahun")
	apitest.Expect(t, o.tryOverview(o.fajar, "2026-11-02", "2026-11-01", "day"), http.StatusUnprocessableEntity, "setahun")
	apitest.Expect(t, o.tryOverview(o.fajar, "2026-11-01", "2026-11-30", "week"), http.StatusUnprocessableEntity, "step")
	apitest.Expect(t, o.tryOverview(o.fajar, "2026-11-31", "2026-12-01", "day"), http.StatusUnprocessableEntity, "")
}

func TestOnlyFinance(t *testing.T) {
	t.Parallel()
	o := open(t)
	apitest.Expect(t, o.tryOverview(o.sari, "2026-11-01", "2026-11-30", "day"), http.StatusForbidden, "")
	apitest.Expect(t, o.tryOverview(o.Device(), "2026-11-01", "2026-11-30", "day"), http.StatusUnauthorized, "")
	apitest.Expect(t, o.tryOverview(o.dika, "2026-11-01", "2026-11-30", "month"), http.StatusOK, "")
}
