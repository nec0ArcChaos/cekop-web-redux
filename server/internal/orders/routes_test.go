package orders_test

import (
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/products"
)

const first, second = "0193e1a0-0000-7000-8000-000000000001", "0193e1a0-0000-7000-8000-000000000002"

// cafe has Dika, the owner, and Sari, who takes orders but may not give a
// discount. The menu has Latte for 20000 and Tubruk for 12500.
type cafe struct {
	apitest.App
	t             *testing.T
	dika, sari    apitest.Device
	latte, tubruk int64
}

func open(t *testing.T) cafe {
	t.Helper()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Penjaga', '{orders}')")
	cafe := cafe{
		App:  app,
		t:    t,
		dika: app.LoggedIn(apitest.Username, apitest.Password),
		sari: app.AddEmployee("Sari", "Penjaga"),
	}
	menu := func() products.Category {
		return apitest.Read[[]products.Category](t, cafe.dika.Send(http.MethodGet, "/menu", nil))[0]
	}
	coffee := menu().ID
	for _, product := range []products.ProductInput{
		{Name: "Latte", CategoryID: coffee, Variants: []products.VariantInput{{Price: 20000}}},
		{Name: "Tubruk", CategoryID: coffee, Variants: []products.VariantInput{{Price: 12500}}},
	} {
		apitest.Expect(t, cafe.dika.Send(http.MethodPost, "/products", product), http.StatusNoContent, "")
	}
	sold := menu().Products
	cafe.latte, cafe.tubruk = sold[0].Variants[0].ID, sold[1].Variants[0].ID
	return cafe
}

// order is two Latte and a Tubruk for Rina, paid in cash.
func (c cafe) order() orders.OrderInput {
	return orders.OrderInput{
		Number:       1,
		MadeAt:       time.Now(),
		CustomerName: " Rina ",
		Service:      "takeaway",
		Items: []orders.OrderItemInput{
			{VariantID: c.latte, Quantity: 2, Price: 20000},
			{VariantID: c.tubruk, Quantity: 1, Price: 12500},
		},
		Total:        52500,
		Payment:      "cash",
		CashReceived: 100000,
	}
}

// add sends an order. It was made by the same person, unless it says otherwise.
func add(by apitest.Device, id string, order orders.OrderInput) apitest.Response {
	if order.MadeBy == 0 {
		order.MadeBy = by.UserID()
	}
	return by.Send(http.MethodPut, "/orders/"+id, order)
}

// saved describes every order in the database, with its items.
func (c cafe) saved() []string {
	c.t.Helper()
	rows, err := c.DB.Query(c.t.Context(), `
		SELECT concat_ws(' ', '#' || o.number, e.username, '"' || o.customer_name || '"', o.service,
			string_agg(i.quantity || 'x' || i.price || CASE WHEN i.price <> i.menu_price THEN ' (menu ' || i.menu_price || ')' ELSE '' END, ' + ' ORDER BY i.variant_id),
			'-' || o.discount, o.discount_percent || '%', '= ' || o.total, o.payment, o.cash_received)
		FROM orders o
		JOIN employees e ON e.id = o.made_by
		JOIN order_items i ON i.order_id = o.id
		GROUP BY o.id, e.username
		ORDER BY o.id`)
	if err != nil {
		c.t.Fatal(err)
	}
	saved, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		c.t.Fatal(err)
	}
	return saved
}

func (c cafe) expectSaved(want ...string) {
	c.t.Helper()
	if got := c.saved(); !slices.Equal(got, want) {
		c.t.Errorf("saved %q, want %q", got, want)
	}
}

func TestTakeOrders(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	today := func(want int32) {
		t.Helper()
		got := apitest.Read[orders.Today](t, cafe.sari.Send(http.MethodGet, "/orders/today", nil))
		if got.LastNumber != want || got.Day == "" || time.Since(got.Now).Abs() > time.Minute {
			t.Errorf("today = %+v, want number %d", got, want)
		}
	}
	today(0)

	apitest.Expect(t, add(cafe.sari, first, cafe.order()), http.StatusNoContent, "")
	today(1)

	byQRIS := cafe.order()
	byQRIS.Number, byQRIS.CustomerName, byQRIS.Service = 2, "", "dine_in"
	byQRIS.Payment, byQRIS.CashReceived = "qris", 0
	apitest.Expect(t, add(cafe.dika, second, byQRIS), http.StatusNoContent, "")
	today(2)

	cafe.expectSaved(
		`#1 sari "Rina" takeaway 2x20000 + 1x12500 -0 = 52500 cash 100000`,
		`#2 dika "" dine_in 2x20000 + 1x12500 -0 = 52500 qris`,
	)

	// Yesterday's orders do not count for today's number.
	cafe.Exec("UPDATE orders SET day = day - 1")
	today(0)
}

// The POS sends an order again if it got no answer the first time.
func TestSameOrderCountsOnce(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	for _, answer := range cafe.AtOnce("orders", func() apitest.Response { return add(cafe.sari, first, cafe.order()) }) {
		apitest.Expect(t, answer, http.StatusNoContent, "")
	}
	again := cafe.order()
	again.CustomerName = "Bayu"
	apitest.Expect(t, add(cafe.sari, first, again), http.StatusNoContent, "")
	cafe.expectSaved(`#1 sari "Rina" takeaway 2x20000 + 1x12500 -0 = 52500 cash 100000`)
}

func TestDiscount(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	order := cafe.order()
	order.DiscountPercent, order.Discount, order.Total = 15, 7900, 44600 // 7875
	apitest.Expect(t, add(cafe.sari, first, order), http.StatusForbidden, "memberi diskon")
	cafe.expectSaved()

	apitest.Expect(t, add(cafe.dika, first, order), http.StatusNoContent, "")
	cafe.expectSaved(`#1 dika "Rina" takeaway 2x20000 + 1x12500 -7900 15% = 44600 cash 100000`)

	var id int64
	if err := cafe.DB.QueryRow(t.Context(), "SELECT id FROM orders").Scan(&id); err != nil {
		t.Fatal(err)
	}
	want := []string{`dika order.discounted {"total": 44600, "discount": 7900}`}
	if got := cafe.ChangeLog("order", id); !slices.Equal(got, want) {
		t.Errorf("change log = %q, want %q", got, want)
	}

	// It can also be for free.
	free := cafe.order()
	free.Discount, free.Total, free.CashReceived = 52500, 0, 0
	apitest.Expect(t, add(cafe.dika, second, free), http.StatusNoContent, "")
}

// An order can wait on the tablet until someone else is logged in there.
func TestSentBySomeoneElse(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	order := cafe.order()
	order.DiscountPercent, order.Discount, order.Total = 15, 7900, 44600

	// What counts is what the one who gave the discount may do, also when the
	// account is switched off by now.
	order.MadeBy = cafe.sari.UserID()
	apitest.Expect(t, add(cafe.dika, first, order), http.StatusForbidden, "memberi diskon")
	order.MadeBy = cafe.dika.UserID()
	cafe.Exec("UPDATE employees SET active = false WHERE username = 'dika'")
	apitest.Expect(t, add(cafe.sari, first, order), http.StatusNoContent, "")
	cafe.expectSaved(`#1 dika "Rina" takeaway 2x20000 + 1x12500 -7900 15% = 44600 cash 100000`)

	var sentBy string
	err := cafe.DB.QueryRow(t.Context(), "SELECT e.username FROM orders o JOIN employees e ON e.id = o.sent_by").Scan(&sentBy)
	if err != nil {
		t.Fatal(err)
	}
	if sentBy != "sari" {
		t.Errorf("sent by %s, want sari", sentBy)
	}

	order.MadeBy = 999
	apitest.Expect(t, add(cafe.sari, second, order), http.StatusUnprocessableEntity, "tidak dikenal")
}

// The customer has paid what the POS said, so the order is saved. The other
// price shows that something was different.
func TestMenuChangedMeanwhile(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.Exec("UPDATE product_variants SET price = 23000 WHERE id = $1", cafe.latte)
	cafe.Exec("UPDATE product_variants SET active = false WHERE id = $1", cafe.tubruk)
	apitest.Expect(t, add(cafe.sari, first, cafe.order()), http.StatusNoContent, "")
	cafe.expectSaved(`#1 sari "Rina" takeaway 2x20000 (menu 23000) + 1x12500 -0 = 52500 cash 100000`)
}

func TestWrongOrders(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	tests := map[string]struct {
		change func(*orders.OrderInput)
		text   string
	}{
		"wrong total":        {func(o *orders.OrderInput) { o.Total = 52000 }, "Totalnya tidak cocok"},
		"wrong percentage":   {func(o *orders.OrderInput) { o.DiscountPercent, o.Discount, o.Total = 10, 5000, 47500 }, "persennya"},
		"discount too large": {func(o *orders.OrderInput) { o.Discount, o.Total = 60000, 0 }, "lebih besar"},
		"not enough cash":    {func(o *orders.OrderInput) { o.CashReceived = 50000 }, "kurang dari totalnya"},
		"unknown item":       {func(o *orders.OrderInput) { o.Items[0].VariantID = 999 }, "tidak dikenal"},
		"item twice": {func(o *orders.OrderInput) {
			o.Items[1] = o.Items[0]
			o.Total = 80000
		}, "tidak dikenal"},
		"no items":        {func(o *orders.OrderInput) { o.Items = []orders.OrderItemInput{} }, "items"},
		"unknown payment": {func(o *orders.OrderInput) { o.Payment = "card" }, "payment"},
		"unknown service": {func(o *orders.OrderInput) { o.Service = "delivery" }, "service"},
		"no number":       {func(o *orders.OrderInput) { o.Number = 0 }, "number"},
	}
	for name, tt := range tests {
		order := cafe.order()
		tt.change(&order)
		answer := add(cafe.dika, first, order)
		if answer.Status != http.StatusUnprocessableEntity || !strings.Contains(answer.Body, tt.text) {
			t.Errorf("%s: got %d %s, want %q", name, answer.Status, answer.Body, tt.text)
		}
	}
	apitest.Expect(t, add(cafe.dika, "1", cafe.order()), http.StatusUnprocessableEntity, "")
	cafe.expectSaved()
}

func TestClockOfTheTablet(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	ahead := cafe.order()
	ahead.MadeAt = time.Now().AddDate(1, 0, 0)
	apitest.Expect(t, add(cafe.sari, first, ahead), http.StatusNoContent, "")

	var difference float64
	err := cafe.DB.QueryRow(t.Context(), "SELECT abs(extract(epoch FROM received_at - made_at)) FROM orders").Scan(&difference)
	if err != nil {
		t.Fatal(err)
	}
	if difference > 5 {
		t.Errorf("made %.0f seconds from when it arrived", difference)
	}
}

func TestEraseNames(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	old, recent := cafe.order(), cafe.order()
	old.MadeAt, recent.MadeAt = time.Now().AddDate(0, 0, -32), time.Now().AddDate(0, 0, -29)
	for id, order := range map[string]orders.OrderInput{first: old, second: recent} {
		apitest.Expect(t, add(cafe.sari, id, order), http.StatusNoContent, "")
	}
	if err := orders.NewService(cafe.DB).Erase(t.Context()); err != nil {
		t.Fatal(err)
	}
	for id, want := range map[string]string{first: "", second: "Rina"} {
		var name string
		if err := cafe.DB.QueryRow(t.Context(), "SELECT customer_name FROM orders WHERE uuid = $1", id).Scan(&name); err != nil {
			t.Fatal(err)
		}
		if name != want {
			t.Errorf("the name on %s is %q, want %q", id, name, want)
		}
	}
}
