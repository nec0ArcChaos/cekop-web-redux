package sales_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/cash"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/platform/wib"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/sales"
)

// cafe has Dika, the owner, and Sari, who only fills in what was sold. The menu
// has Latte in two variants and Tubruk in one.
type cafe struct {
	apitest.App
	t    *testing.T
	dika apitest.Device
	sari apitest.Device
}

func open(t *testing.T) cafe {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Penutup', '{sales}')")
	cafe := cafe{
		App:  app,
		t:    t,
		dika: app.LoggedIn(apitest.Username, apitest.Password),
		sari: app.AddEmployee("Sari", "Penutup"),
	}
	coffee := cafe.menu()[0].ID
	for _, product := range []products.ProductInput{
		{Name: "Latte", CategoryID: coffee, Variants: []products.VariantInput{{Name: "Panas", Price: 20000}, {Name: "Dingin", Price: 22000}}},
		{Name: "Tubruk", CategoryID: coffee, Variants: []products.VariantInput{{Price: 12000}}},
	} {
		apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/products", product), http.StatusNoContent, "")
	}
	return cafe
}

func (c cafe) menu() []products.Category {
	c.t.Helper()
	return apitest.Read[[]products.Category](c.t, c.dika.Send(http.MethodGet, "/menu", nil))
}

// variant finds one by what people call it, such as "Latte, Panas".
func (c cafe) variant(name string) int64 {
	c.t.Helper()
	for _, category := range c.menu() {
		for _, product := range category.Products {
			for _, variant := range product.Variants {
				if strings.TrimSuffix(product.Name+", "+variant.Name, ", ") == name {
					return variant.ID
				}
			}
		}
	}
	c.t.Fatalf("%s is not on the menu", name)
	return 0
}

// day returns the date this many days from today.
func day(days int) string { return wib.Date(time.Now().AddDate(0, 0, days)) }

func path(date string) string { return "/sales/" + date }

func (c cafe) get(date string) sales.DaySales {
	c.t.Helper()
	answer := c.dika.Send(http.MethodGet, path(date), nil)
	if strings.Contains(answer.Body, "null") {
		c.t.Errorf("the apps expect empty lists instead of null: %s", answer.Body)
	}
	return apitest.Read[sales.DaySales](c.t, answer)
}

// sold is a quantity for each name on the menu.
type sold map[string]int32

func (c cafe) input(version int32, sold sold) sales.SalesInput {
	c.t.Helper()
	input := sales.SalesInput{Version: version, Items: []sales.SoldItemInput{}}
	for name, quantity := range sold {
		input.Items = append(input.Items, sales.SoldItemInput{VariantID: c.variant(name), Quantity: quantity})
	}
	return input
}

// save fills in a day, and returns what is there after it.
func (c cafe) save(by apitest.Device, date string, sold sold) sales.DaySales {
	c.t.Helper()
	input := c.input(c.get(date).Version, sold)
	apitest.Expect(c.t, by.Send(http.MethodPut, path(date), input), http.StatusNoContent, "")
	return c.get(date)
}

func (c cafe) tryCancel(by apitest.Device, date string, version int32, reason string) apitest.Response {
	c.t.Helper()
	body := sales.SalesCancellation{Version: version, Reason: reason}
	return by.Send(http.MethodPut, path(date)+"/cancellation", body)
}

// describe writes down what was sold, such as "3 Latte, Panas @20000".
func describe(sale *sales.Sale) []string {
	if sale == nil {
		return nil
	}
	lines := []string{}
	for _, item := range sale.Items {
		name := strings.TrimSuffix(item.Product+", "+item.Variant, ", ")
		lines = append(lines, fmt.Sprintf("%d %s @%d", item.Quantity, name, item.Price))
	}
	return lines
}

func expectSold(t *testing.T, sale *sales.Sale, want ...string) {
	t.Helper()
	if got := describe(sale); !slices.Equal(got, want) {
		t.Errorf("sold %q, want %q", got, want)
	}
}

func TestRecordADay(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	if got, want := cafe.get(day(0)), (sales.DaySales{Date: day(0), Orders: []orders.Order{}, CashCounts: []cash.Count{}, Cancelled: []sales.Sale{}}); !reflect.DeepEqual(got, want) {
		t.Errorf("before anyone fills it in: got %+v, want %+v", got, want)
	}

	got := cafe.save(cafe.sari, day(0), sold{"Latte, Panas": 3, "Latte, Dingin": 5, "Tubruk": 0})
	expectSold(t, got.Sale, "5 Latte, Dingin @22000", "3 Latte, Panas @20000")
	if got.Version != 1 || got.Sale.Quantity != 8 || got.Sale.Total != 170000 || got.Sale.SavedBy != "Sari" {
		t.Errorf("got %+v", got.Sale)
	}
	if age := time.Since(got.Sale.SavedAt); age < -time.Minute || age > time.Minute {
		t.Errorf("saved at %v", got.Sale.SavedAt)
	}

	// The most popular comes first, and after that it goes by name.
	got = cafe.save(cafe.sari, day(-1), sold{"Tubruk": 4, "Latte, Dingin": 4, "Latte, Panas": 4})
	expectSold(t, got.Sale, "4 Latte, Panas @20000", "4 Latte, Dingin @22000", "4 Tubruk @12000")
}

func TestNothingWasSold(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	got := cafe.save(cafe.sari, day(0), sold{"Tubruk": 0})
	if got.Version != 1 || got.Sale == nil || len(got.Sale.Items) != 0 || got.Sale.Total != 0 {
		t.Errorf("got %+v", got)
	}
}

func TestDayTotals(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.save(cafe.dika, day(-1), sold{"Latte, Panas": 3, "Latte, Dingin": 5})
	cafe.save(cafe.dika, day(-3), sold{"Tubruk": 2})
	cafe.Exec("INSERT INTO closings (first_day, last_day, reason) VALUES ($1::date, $2::date, ''), ($2::date, $2::date, '')", day(-3), day(-2))

	list := func(by apitest.Device, from, to string) apitest.Response {
		return by.Send(http.MethodGet, fmt.Sprintf("/sales?from=%s&to=%s", from, to), nil)
	}
	got := apitest.Read[[]sales.DayTotal](t, list(cafe.dika, day(-4), day(0)))
	want := []sales.DayTotal{
		{Date: day(-4)},
		{Date: day(-3), Recorded: true, Closed: true, Quantity: 2, Total: 24000},
		{Date: day(-2), Closed: true},
		{Date: day(-1), Recorded: true, Quantity: 8, Total: 170000},
		{Date: day(0)},
	}
	if !slices.Equal(got, want) {
		t.Errorf("got  %+v\nwant %+v", got, want)
	}

	if got := apitest.Read[[]sales.DayTotal](t, list(cafe.dika, "2026-03-01", "2026-05-01")); len(got) != 62 {
		t.Errorf("two months have %d days", len(got))
	}
	apitest.Expect(t, list(cafe.dika, "2026-03-01", "2026-05-02"), http.StatusUnprocessableEntity, "paling banyak dua bulan")
	if got := apitest.Read[[]sales.DayTotal](t, list(cafe.sari, day(-1), day(0))); len(got) != 2 {
		t.Errorf("Sari gets %+v", got)
	}
	apitest.Expect(t, list(cafe.sari, day(-2), day(0)), http.StatusForbidden, "hari ini dan kemarin")
}

func TestOldDaysNeedAPermission(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for _, date := range []string{day(0), day(-1), day(-2), day(-400)} {
		cafe.save(cafe.dika, date, sold{"Tubruk": 1})
	}

	input := cafe.input(1, sold{"Tubruk": 2})
	for _, date := range []string{day(0), day(-1)} {
		apitest.Expect(t, cafe.sari.Send(http.MethodGet, path(date), nil), http.StatusOK, "Tubruk")
		apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(date), input), http.StatusNoContent, "")
	}
	for _, date := range []string{day(-2), day(-400)} {
		apitest.Expect(t, cafe.sari.Send(http.MethodGet, path(date), nil), http.StatusForbidden, "hari ini dan kemarin")
		apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(date), input), http.StatusForbidden, "hari ini dan kemarin")
		expectSold(t, cafe.get(date).Sale, "1 Tubruk @12000")
	}

	for _, device := range []apitest.Device{cafe.dika, cafe.sari} {
		apitest.Expect(t, device.Send(http.MethodGet, path(day(1)), nil), http.StatusUnprocessableEntity, "belum tiba")
		apitest.Expect(t, device.Send(http.MethodPut, path(day(1)), input), http.StatusUnprocessableEntity, "belum tiba")
		apitest.Expect(t, device.Send(http.MethodGet, path("2026-02-30"), nil), http.StatusUnprocessableEntity, "")
	}
}

func TestCorrectADay(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.save(cafe.sari, day(0), sold{"Latte, Panas": 3, "Latte, Dingin": 5})
	// New prices only count for what is added after it.
	cafe.Exec("UPDATE product_variants SET price = price + 1000")

	corrected := sold{"Latte, Panas": 4, "Latte, Dingin": 0, "Tubruk": 2}
	got := cafe.save(cafe.dika, day(0), corrected)
	expectSold(t, got.Sale, "4 Latte, Panas @20000", "2 Tubruk @13000")
	if got.Version != 2 || got.Sale.Total != 106000 || got.Sale.SavedBy != "Dika" {
		t.Errorf("got version %d, %+v", got.Version, got.Sale)
	}

	if again := cafe.save(cafe.sari, day(0), corrected); !reflect.DeepEqual(again, got) {
		t.Errorf("nothing was different, but got %+v, want %+v", again, got)
	}
}

func TestWhatIsNoLongerOnTheMenu(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	// Both can have been sold earlier that day.
	input := cafe.input(0, sold{"Latte, Dingin": 2, "Tubruk": 1})
	cafe.Exec("UPDATE product_variants SET active = false WHERE name = 'Dingin'")
	cafe.Exec("UPDATE products SET active = false WHERE name = 'Tubruk'")
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(day(0)), input), http.StatusNoContent, "")
	expectSold(t, cafe.get(day(0)).Sale, "2 Latte, Dingin @22000", "1 Tubruk @12000")
}

func TestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.Exec("UPDATE product_variants SET price = 0 WHERE name = 'Dingin'")
	hot, iced, tubruk := cafe.variant("Latte, Panas"), cafe.variant("Latte, Dingin"), cafe.variant("Tubruk")

	item := func(id int64, quantity any) map[string]any {
		return map[string]any{"variantId": id, "quantity": quantity}
	}
	for name, tt := range map[string]struct {
		second map[string]any
		want   string
	}{
		"without a price":     {item(iced, 1), "Harganya belum diisi."},
		"not a product":       {item(999, 1), "Menu ini tidak bisa diisi."},
		"in the list already": {item(tubruk, 0), "Menu ini tidak bisa diisi."},
		"below zero":          {item(hot, -1), "Minimal 0."},
		"too many":            {item(hot, 10000), "Maksimal 9999."},
		"half a cup":          {item(hot, 1.5), "Isi dengan angka bulat."},
		"not a number":        {item(hot, nil), "Isi dengan angka bulat."},
	} {
		t.Run(name, func(t *testing.T) {
			body := map[string]any{"version": 0, "items": []any{item(tubruk, 1), tt.second}}
			want := fmt.Sprintf(`"name":"items[1].quantity","message":"%s`, tt.want)
			apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(day(0)), body), http.StatusUnprocessableEntity, want)
		})
	}
	if got := cafe.get(day(0)); got.Sale != nil || got.Version != 0 {
		t.Errorf("a refused count was saved: %+v", got)
	}
	// Without a price it is fine as long as nobody bought it.
	cafe.save(cafe.sari, day(0), sold{"Latte, Dingin": 0, "Tubruk": 9999})
}

func TestCancelADay(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	before := cafe.save(cafe.sari, day(0), sold{"Tubruk": 2})

	apitest.Expect(t, cafe.tryCancel(cafe.sari, day(0), 1, "Salah tanggal"), http.StatusForbidden, "tidak punya akses")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, "  "), http.StatusUnprocessableEntity, `"name":"reason","message":"Wajib diisi."`)
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(-1), 0, "Salah tanggal"), http.StatusNotFound, "Belum ada penjualan")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, " Salah tanggal "), http.StatusNoContent, "")

	got := cafe.get(day(0))
	if got.Sale != nil || got.Version != 2 || len(got.Cancelled) != 1 {
		t.Fatalf("got %+v", got)
	}
	cancelled := got.Cancelled[0]
	if why := cancelled.Cancellation; why == nil || why.By != "Dika" || why.Reason != "Salah tanggal" || time.Since(why.At) > time.Minute {
		t.Errorf("cancellation = %+v", why)
	}
	cancelled.Cancellation = nil
	if !reflect.DeepEqual(cancelled, *before.Sale) {
		t.Errorf("got %+v, want %+v", cancelled, *before.Sale)
	}
	today := fmt.Sprintf("/sales?from=%[1]s&to=%[1]s", day(0))
	apitest.Expect(t, cafe.dika.Send(http.MethodGet, today, nil), http.StatusOK, `"recorded":false,"closed":false,"quantity":0,"total":0`)
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 2, "Sekali lagi"), http.StatusNotFound, "Belum ada penjualan")

	// The day can be filled in again, and cancelled again.
	again := cafe.save(cafe.sari, day(0), sold{"Latte, Panas": 1})
	expectSold(t, again.Sale, "1 Latte, Panas @20000")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), again.Version, "Masih salah"), http.StatusNoContent, "")
	if got := cafe.get(day(0)); got.Sale != nil || len(got.Cancelled) != 2 {
		t.Errorf("got %+v", got)
	}
}

func TestSomeoneElseWasFirst(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	opened := cafe.input(0, sold{"Tubruk": 9})
	expectConflict := func(answer apitest.Response) {
		t.Helper()
		apitest.Expect(t, answer, http.StatusConflict, "baru saja diubah orang lain")
	}

	cafe.save(cafe.sari, day(0), sold{"Tubruk": 1})
	expectConflict(cafe.dika.Send(http.MethodPut, path(day(0)), opened))
	expectConflict(cafe.tryCancel(cafe.dika, day(0), 0, "Salah tanggal"))

	// After it was cancelled and filled in again, it is not the same one either.
	opened.Version = 1
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, "Salah tanggal"), http.StatusNoContent, "")
	expectConflict(cafe.sari.Send(http.MethodPut, path(day(0)), opened))
	cafe.save(cafe.sari, day(0), sold{"Tubruk": 2})
	expectConflict(cafe.sari.Send(http.MethodPut, path(day(0)), opened))
	expectSold(t, cafe.get(day(0)).Sale, "2 Tubruk @12000")
}

func TestOnlyOneOfThreeIsSaved(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for version, quantity := range []int32{1, 2} {
		input := cafe.input(int32(version), sold{"Tubruk": quantity})
		saved := 0
		for _, answer := range cafe.AtOnce("sales", func() apitest.Response {
			return cafe.sari.Send(http.MethodPut, path(day(0)), input)
		}) {
			if answer.Status == http.StatusNoContent {
				saved++
			} else {
				apitest.Expect(t, answer, http.StatusConflict, "baru saja diubah orang lain")
			}
		}
		if got := cafe.get(day(0)); saved != 1 || got.Version != int32(version)+1 {
			t.Errorf("%d of them were saved, and the version is %d", saved, got.Version)
		}
	}
}

func TestSalesChangesAreLogged(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	id := cafe.save(cafe.sari, day(0), sold{"Latte, Panas": 3, "Latte, Dingin": 5}).Sale.ID
	corrected := sold{"Latte, Panas": 4, "Tubruk": 2}
	cafe.save(cafe.dika, day(0), corrected)
	cafe.save(cafe.sari, day(0), corrected)
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 2, "Salah tanggal"), http.StatusNoContent, "")

	date := day(0)
	want := []string{
		`sari sales.added {"date": "` + date + `", "total": 170000, "quantity": 8}`,
		`dika sales.edited {"date": "` + date + `", "changes": [{"to": 0, "from": 5, "name": "Latte, Dingin"}, {"to": 4, "from": 3, "name": "Latte, Panas"}, {"to": 2, "from": 0, "name": "Tubruk"}]}`,
		`dika sales.cancelled {"date": "` + date + `", "total": 104000, "reason": "Salah tanggal", "quantity": 6}`,
	}
	if got := cafe.ChangeLog("sales", id); !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestStartingRoles(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for name, want := range map[string]int{"Admin": http.StatusOK, "Bartender": http.StatusForbidden, "Kasir": http.StatusForbidden} {
		device := cafe.AddEmployee("Rina"+name, name)
		apitest.Expect(t, device.Send(http.MethodGet, path(day(0)), nil), http.StatusOK, "")
		apitest.Expect(t, device.Send(http.MethodGet, path(day(-2)), nil), want, "")
	}
}

func TestReport(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	report := func(by apitest.Device, from, to string) apitest.Response {
		return by.Send(http.MethodGet, fmt.Sprintf("/sales/report?from=%s&to=%s", from, to), nil)
	}
	empty := apitest.Read[sales.Report](t, report(cafe.dika, day(-1), day(0)))
	if empty.FirstDay != "" || len(empty.Days) != 2 || len(empty.Items) != 0 {
		t.Errorf("before anything was sold: %+v", empty)
	}

	cafe.save(cafe.dika, day(-5), sold{"Tubruk": 9})
	cafe.save(cafe.dika, day(-2), sold{"Latte, Panas": 3, "Tubruk": 1})
	cafe.save(cafe.dika, day(-1), sold{"Latte, Panas": 2, "Latte, Dingin": 5})
	// Only what counts, at the price of that day.
	cafe.Exec("UPDATE product_variants SET price = price * 2")
	cafe.save(cafe.dika, day(0), sold{"Latte, Dingin": 1})
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(0), 1, "Salah tanggal"), http.StatusNoContent, "")

	got := apitest.Read[sales.Report](t, report(cafe.dika, day(-2), day(0)))
	if got.FirstDay != day(-5) {
		t.Errorf("first day %s, want %s", got.FirstDay, day(-5))
	}
	if len(got.Days) != 3 || got.Days[0].Total != 72000 || got.Days[1].Total != 150000 || got.Days[2].Recorded {
		t.Errorf("days %+v", got.Days)
	}
	want := []sales.ItemTotal{
		// With as many sold, what brought in more comes first.
		{VariantID: cafe.variant("Latte, Dingin"), Category: "Kopi", Product: "Latte", Variant: "Dingin", Quantity: 5, Total: 110000},
		{VariantID: cafe.variant("Latte, Panas"), Category: "Kopi", Product: "Latte", Variant: "Panas", Quantity: 5, Total: 100000},
		{VariantID: cafe.variant("Tubruk"), Category: "Kopi", Product: "Tubruk", Quantity: 1, Total: 12000},
	}
	if !slices.Equal(got.Items, want) {
		t.Errorf("items\n got %+v\nwant %+v", got.Items, want)
	}

	// 2024 has a leap day.
	if year := apitest.Read[sales.Report](t, report(cafe.dika, "2024-01-01", "2024-12-31")); len(year.Days) != 366 {
		t.Errorf("a year has %d days", len(year.Days))
	}
	apitest.Expect(t, report(cafe.dika, "2024-01-01", "2025-01-01"), http.StatusUnprocessableEntity, "paling lama setahun")
	apitest.Expect(t, report(cafe.dika, day(0), day(1)), http.StatusUnprocessableEntity, "belum tiba")
	apitest.Expect(t, report(cafe.sari, day(0), day(0)), http.StatusForbidden, "tidak punya akses")
}

// order sends one from the POS for yesterday, such as 2 Latte, Panas. It costs
// what is on the menu, less the discount.
func (c cafe) order(id int, payment string, discount int64, sold sold) {
	c.t.Helper()
	noon, err := wib.At(day(-1), "12:00")
	if err != nil {
		c.t.Fatal(err)
	}
	order := orders.OrderInput{
		Number:   int32(id),
		MadeBy:   c.dika.UserID(),
		MadeAt:   noon.Add(time.Duration(id) * time.Minute),
		Service:  "dine_in",
		Discount: discount,
		Total:    -discount,
		Payment:  payment,
	}
	for _, category := range c.menu() {
		for _, product := range category.Products {
			for _, variant := range product.Variants {
				quantity := sold[strings.TrimSuffix(product.Name+", "+variant.Name, ", ")]
				if quantity == 0 {
					continue
				}
				order.Items = append(order.Items, orders.OrderItemInput{VariantID: variant.ID, Quantity: quantity, Price: variant.Price})
				order.Total += int64(quantity) * variant.Price
			}
		}
	}
	if payment == "cash" {
		order.CashReceived = order.Total
	}
	apitest.Expect(c.t, c.dika.Send(http.MethodPut, orderPath(id), order), http.StatusNoContent, "")
}

func orderPath(id int) string { return fmt.Sprintf("/orders/0193e1a0-0000-7000-8000-%012d", id) }

func (c cafe) cancelOrder(id int) {
	c.t.Helper()
	answer := c.dika.Send(http.MethodPut, orderPath(id)+"/cancellation", orders.CancellationInput{Reason: "Salah pesan"})
	apitest.Expect(c.t, answer, http.StatusNoContent, "")
}

func TestOrdersCount(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.order(1, "cash", 0, sold{"Latte, Panas": 2, "Tubruk": 1}) // 52000
	cafe.order(2, "qris", 2000, sold{"Latte, Dingin": 3})          // 64000
	cafe.Exec("UPDATE product_variants SET price = 25000 WHERE price = 20000")
	cafe.order(3, "cash", 5000, sold{"Latte, Panas": 1, "Tubruk": 3}) // 56000

	got := cafe.get(day(-1))
	if got.POS == nil || got.Sale != nil {
		t.Fatalf("got %+v", got)
	}
	expectSold(t, &sales.Sale{Items: got.POS.Items}, "4 Tubruk @12000", "3 Latte, Dingin @22000", "2 Latte, Panas @20000", "1 Latte, Panas @25000")
	if pos := got.POS; pos.Quantity != 10 || pos.Total != 172000 || pos.Discount != 7000 || pos.Cash != 108000 || pos.QRIS != 64000 {
		t.Errorf("got %+v", pos)
	}
	latest := got.Orders[0]
	if got.POS.Orders != 3 || len(got.Orders) != 3 || latest.Number != 3 || latest.MadeBy != "Dika" || latest.Total != 56000 || len(latest.Items) != 2 {
		t.Errorf("orders %+v", got.Orders)
	}

	want := sales.DayTotal{Date: day(-1), Recorded: true, Quantity: 10, Total: 172000, Discount: 7000, Cash: 108000, QRIS: 64000}
	days := apitest.Read[[]sales.DayTotal](t, cafe.sari.Send(http.MethodGet, fmt.Sprintf("/sales?from=%s&to=%s", day(-1), day(0)), nil))
	if days[0] != want || days[1].Recorded {
		t.Errorf("days %+v, want %+v first", days, want)
	}
	report := apitest.Read[sales.Report](t, cafe.dika.Send(http.MethodGet, fmt.Sprintf("/sales/report?from=%s&to=%s", day(-1), day(0)), nil))
	if report.FirstDay != day(-1) || report.Days[0] != want {
		t.Errorf("report %+v", report)
	}
	// Each item is there once, at the prices it had, without the discounts.
	var items []string
	for _, item := range report.Items {
		items = append(items, fmt.Sprintf("%d %s %s = %d", item.Quantity, item.Product, item.Variant, item.Total))
	}
	if want := []string{"4 Tubruk  = 48000", "3 Latte Dingin = 66000", "3 Latte Panas = 65000"}; !slices.Equal(items, want) {
		t.Errorf("items %q, want %q", items, want)
	}
}

// A count by hand would be the same sales again.
func TestOrdersTakeThePlaceOfACount(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	total := func() int64 {
		t.Helper()
		return apitest.Read[[]sales.DayTotal](t, cafe.dika.Send(http.MethodGet, fmt.Sprintf("/sales?from=%s&to=%s", day(-1), day(-1)), nil))[0].Total
	}
	before := cafe.save(cafe.sari, day(-1), sold{"Tubruk": 4})
	if got := total(); got != 48000 {
		t.Errorf("counted by hand: %d", got)
	}
	cafe.order(1, "cash", 0, sold{"Tubruk": 5})
	if got := total(); got != 60000 {
		t.Errorf("with an order: %d, want 60000", got)
	}

	// It stays visible, but nobody can change it any more.
	got := cafe.get(day(-1))
	expectSold(t, got.Sale, "4 Tubruk @12000")
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(day(-1)), cafe.input(before.Version, sold{"Tubruk": 5})), http.StatusConflict, "sudah masuk dari kasir")
	apitest.Expect(t, cafe.tryCancel(cafe.dika, day(-1), before.Version, "Sudah dari kasir"), http.StatusNoContent, "")
	if got := total(); got != 60000 {
		t.Errorf("after cancelling the count: %d, want 60000", got)
	}
}

func TestCancelledOrdersDoNotCount(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	report := func() (sales.DayTotal, int) {
		t.Helper()
		got := apitest.Read[sales.Report](t, cafe.dika.Send(http.MethodGet, fmt.Sprintf("/sales/report?from=%s&to=%s", day(-1), day(-1)), nil))
		return got.Days[0], len(got.Items)
	}
	counted := cafe.save(cafe.sari, day(-1), sold{"Latte, Dingin": 1}) // 22000
	cafe.order(1, "cash", 0, sold{"Tubruk": 1})                        // 12000
	cafe.order(2, "qris", 1000, sold{"Latte, Panas": 2})               // 39000

	cafe.cancelOrder(2)
	want := sales.DayTotal{Date: day(-1), Recorded: true, Quantity: 1, Total: 12000, Cash: 12000}
	if total, items := report(); total != want || items != 1 {
		t.Errorf("got %+v with %d items, want %+v", total, items, want)
	}
	got := cafe.get(day(-1))
	if pos := got.POS; pos == nil || pos.Orders != 1 || pos.Total != 12000 || pos.QRIS != 0 || pos.Discount != 0 {
		t.Errorf("got %+v", pos)
	}
	expectSold(t, &sales.Sale{Items: got.POS.Items}, "1 Tubruk @12000")
	if len(got.Orders) != 2 || got.Orders[0].Cancellation == nil || got.Orders[1].Cancellation != nil {
		t.Errorf("orders %+v", got.Orders)
	}

	// Without any order left, the count is all there is, so it can change again.
	cafe.cancelOrder(1)
	want = sales.DayTotal{Date: day(-1), Recorded: true, Quantity: 1, Total: 22000}
	if total, items := report(); total != want || items != 1 {
		t.Errorf("got %+v with %d items, want %+v", total, items, want)
	}
	if got := cafe.get(day(-1)); got.POS != nil || len(got.Orders) != 2 {
		t.Errorf("got %+v", got)
	}
	edited := cafe.sari.Send(http.MethodPut, path(day(-1)), cafe.input(counted.Version, sold{"Tubruk": 5}))
	apitest.Expect(t, edited, http.StatusNoContent, "")
	if total, _ := report(); total.Total != 60000 {
		t.Errorf("after a correction: %+v", total)
	}
}
