package reservations_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/reservations"
	"ceritakopi/server/internal/stock"
)

func (c cafe) trySetPrice(by apitest.Device, reservation reservations.Reservation, price int64) apitest.Response {
	c.t.Helper()
	return by.Send(http.MethodPut, path(reservation.ID, "/price"), map[string]any{"version": reservation.Version, "price": price})
}

func (c cafe) tryPay(reservation reservations.Reservation, method string) apitest.Response {
	c.t.Helper()
	return c.sari.Send(http.MethodPut, path(reservation.ID, "/payment"), map[string]any{"version": reservation.Version, "method": method})
}

func (c cafe) tryCancelPayment(by apitest.Device, reservation reservations.Reservation) apitest.Response {
	c.t.Helper()
	return by.Send(http.MethodPut, path(reservation.ID, "/payment/cancellation"), map[string]any{"version": reservation.Version})
}

// tryEditMenu changes what the customer gets, and keeps the rest.
func (c cafe) tryEditMenu(reservation reservations.Reservation, codes ...string) apitest.Response {
	c.t.Helper()
	body := with(visitAt(reservation.Date, reservation.Time), map[string]any{
		"version":     reservation.Version,
		"preparation": map[string]any{"bartenderId": reservation.BartenderID, "items": codes},
	})
	return c.sari.Send(http.MethodPut, path(reservation.ID, ""), body)
}

// logged returns the entries in the change log about a reservation that start
// with the action.
func (c cafe) logged(id int64, action string) []string {
	c.t.Helper()
	var found []string
	for _, entry := range c.ChangeLog("reservation", id) {
		if _, rest, _ := strings.Cut(entry, " "); strings.HasPrefix(rest, action) {
			found = append(found, entry)
		}
	}
	return found
}

func TestPriceIsTheMenuAndTheFee(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	apitest.Expect(t, cafe.trySetPrice(cafe.dika, waiting, 60000), http.StatusConflict, "Konfirmasi dulu")

	confirmed := cafe.confirm(waiting)
	if confirmed.MenuPrice != 25000 || confirmed.Fee != 50000 || confirmed.Price != 75000 {
		t.Errorf("confirmed for %+v", confirmed)
	}

	// A new fee is for what is confirmed after it.
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, "/reservations/settings/price", map[string]any{"fee": 60000}), http.StatusForbidden, "")
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, "/reservations/settings/price", map[string]any{"fee": 60000}), http.StatusNoContent, "")
	if got := cafe.options().Fee; got != 60000 {
		t.Errorf("the fee is %d", got)
	}
	kopi, panas, dingin := cafe.code("Kopi susu"), cafe.code("Teh tarik, Panas"), cafe.code("Teh tarik, Dingin")
	more := apitest.Read[reservations.Reservation](t, cafe.tryEditMenu(confirmed, kopi, panas))
	if more.MenuPrice != 40000 || more.Fee != 50000 || more.Price != 90000 {
		t.Errorf("after the menu changed: %+v", more)
	}
	if later := cafe.confirm(cafe.add(visitAt(day(1), "16:00"))); later.Fee != 60000 || later.Price != 85000 {
		t.Errorf("confirmed after the fee changed: %+v", later)
	}

	// What the reservation has keeps its price. The rest costs what it costs now.
	cafe.Exec("UPDATE product_variants SET price = price + 1000")
	again := apitest.Read[reservations.Reservation](t, cafe.tryEditMenu(more, panas, dingin))
	if again.MenuPrice != 33000 || again.Price != 83000 || again.Menu != "Teh tarik, Panas + Teh tarik, Dingin" {
		t.Errorf("after the menu changed again: %+v", again)
	}
	cafe.Exec("UPDATE products SET active = false")
	kept := apitest.Read[reservations.Reservation](t, cafe.tryEditMenu(again, dingin))
	if kept.MenuPrice != 18000 {
		t.Errorf("kept %+v", kept)
	}
	apitest.Expect(t, cafe.tryEditMenu(kept, dingin, kopi), http.StatusUnprocessableEntity, "sudah tidak ada di menu")
}

func TestOnlyOwnersChangeThePrice(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	confirmed := cafe.confirm(cafe.add(visit(day(1))))
	apitest.Expect(t, cafe.trySetPrice(cafe.sari, confirmed, 60000), http.StatusForbidden, "")
	apitest.Expect(t, cafe.trySetPrice(cafe.dika, confirmed, -1), http.StatusUnprocessableEntity, "")

	cheaper := apitest.Read[reservations.Reservation](t, cafe.trySetPrice(cafe.dika, confirmed, 60000))
	if cheaper.Price != 60000 || cheaper.PriceSetBy != "Dika" || cheaper.MenuPrice != 25000 || cheaper.Fee != 50000 {
		t.Errorf("after Dika changed it: %+v", cheaper)
	}
	apitest.Expect(t, cafe.trySetPrice(cafe.dika, confirmed, 70000), http.StatusConflict, "diubah orang lain")

	// The price stays while the menu costs the same, such as when only the
	// address changes. Another menu needs another price.
	same := apitest.Read[reservations.Reservation](t, cafe.tryEditMenu(cheaper, cafe.code("Kopi susu")))
	if same.Price != 60000 || same.PriceSetBy != "Dika" {
		t.Errorf("after the same menu: %+v", same)
	}
	other := apitest.Read[reservations.Reservation](t, cafe.tryEditMenu(same, cafe.code("Teh tarik, Panas")))
	if other.Price != 65000 || other.PriceSetBy != "" {
		t.Errorf("after another menu: %+v", other)
	}

	// The menu and the fee together are no price of an owner.
	set := apitest.Read[reservations.Reservation](t, cafe.trySetPrice(cafe.dika, other, 50000))
	back := apitest.Read[reservations.Reservation](t, cafe.trySetPrice(cafe.dika, set, 65000))
	if back.Price != 65000 || back.PriceSetBy != "" {
		t.Errorf("after setting it back: %+v", back)
	}

	got := cafe.logged(confirmed.ID, "reservation.price_changed")
	want := []string{
		`dika reservation.price_changed {"to": 60000, "from": 75000, "name": "Rina"}`,
		`dika reservation.price_changed {"to": 50000, "from": 65000, "name": "Rina"}`,
		`dika reservation.price_changed {"to": 65000, "from": 50000, "name": "Rina"}`,
	}
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

func TestPayment(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	waiting := cafe.add(visit(day(1)))
	apitest.Expect(t, cafe.tryPay(waiting, "cash"), http.StatusConflict, "Konfirmasi dulu")
	confirmed := cafe.confirm(waiting)
	apitest.Expect(t, cafe.tryPay(confirmed, "qris"), http.StatusUnprocessableEntity, "")

	paid := apitest.Read[reservations.Reservation](t, cafe.tryPay(confirmed, "transfer"))
	if paid.Payment == nil || paid.Payment.Method != reservations.Transfer || paid.Payment.By != "Sari" || paid.Payment.At.IsZero() || paid.Payable {
		t.Fatalf("after paying: %+v", paid)
	}
	apitest.Expect(t, cafe.tryPay(paid, "cash"), http.StatusConflict, "diubah orang lain")

	// What was paid for stays as it is. Who brings it can still change.
	apitest.Expect(t, cafe.tryEditMenu(paid, cafe.code("Teh tarik, Panas")), http.StatusConflict, "sudah dibayar")
	apitest.Expect(t, cafe.trySetPrice(cafe.dika, paid, 60000), http.StatusConflict, "sudah dibayar")
	moved := with(visitAt(day(1), "16:00"), map[string]any{
		"version":     paid.Version,
		"preparation": map[string]any{"bartenderId": cafe.bartender("Dika"), "items": cafe.items("Kopi susu")},
	})
	edited := apitest.Read[reservations.Reservation](t, cafe.sari.Send(http.MethodPut, path(paid.ID, ""), moved))
	if edited.Bartender != "Dika" || edited.Time != "16:00" || edited.Payment == nil || edited.Price != 75000 {
		t.Errorf("after the edit: %+v", edited)
	}

	// Only an owner takes it back.
	apitest.Expect(t, cafe.tryCancelPayment(cafe.sari, edited), http.StatusForbidden, "")
	unpaid := apitest.Read[reservations.Reservation](t, cafe.tryCancelPayment(cafe.dika, edited))
	if unpaid.Payment != nil || !unpaid.Payable {
		t.Errorf("after taking it back: %+v", unpaid)
	}
	apitest.Expect(t, cafe.tryCancelPayment(cafe.dika, unpaid), http.StatusConflict, "belum dibayar")

	// Payments can be written down until the visit is over, but not when it
	// did not happen.
	done := cafe.setStatus(unpaid, reservations.Done)
	apitest.Expect(t, cafe.tryPay(done, "cash"), http.StatusOK, `"method":"cash"`)
	missed := cafe.setStatus(cafe.confirm(cafe.add(visitAt(day(1), "19:00"))), reservations.NoShow)
	apitest.Expect(t, cafe.tryPay(missed, "cash"), http.StatusConflict, "Konfirmasi dulu")

	got := cafe.logged(confirmed.ID, "reservation.pa")
	want := []string{
		`sari reservation.paid {"name": "Rina", "price": 75000, "method": "transfer"}`,
		`dika reservation.payment_cancelled {"name": "Rina", "price": 75000, "method": "transfer"}`,
		`sari reservation.paid {"name": "Rina", "price": 75000, "method": "cash"}`,
	}
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

// A reservation that was paid and then cancelled can come back. It keeps the
// fee that was paid, also if the fee has changed since.
func TestPaidReservationComesBack(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	paid := apitest.Read[reservations.Reservation](t, cafe.tryPay(cafe.confirm(cafe.add(visit(day(1)))), "cash"))
	waiting := cafe.setStatus(cafe.setStatus(paid, reservations.Cancelled), reservations.Waiting)
	cafe.Exec("UPDATE reservation_settings SET fee = 60000")

	body := map[string]any{"version": waiting.Version, "bartenderId": cafe.bartender("Sari"), "items": cafe.items("Kopi susu")}
	apitest.Expect(t, cafe.sari.Send(http.MethodPut, path(waiting.ID, "/confirmation"), body), http.StatusOK, `"fee":50000,"price":75000`)
}

// What a paid reservation has comes out of the stock on the day it was paid,
// and goes back when the payment is taken back.
func TestPaymentTakesFromTheStock(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	answer := cafe.dika.Send(http.MethodPost, "/ingredients", stock.IngredientInput{Name: "Susu", Unit: stock.Millilitre})
	milk := apitest.Read[stock.Ingredient](t, answer)
	menu := apitest.Read[[]stock.MenuRecipe](t, cafe.dika.Send(http.MethodGet, "/menu-recipes", nil))
	kopi := menu[slices.IndexFunc(menu, func(item stock.MenuRecipe) bool { return item.Product == "Kopi susu" })]
	recipe := stock.MenuRecipeEdit{Lines: []stock.RecipeLineInput{{IngredientID: milk.ID, Quantity: 150}}}
	apitest.Expect(t, cafe.dika.Send(http.MethodPut, fmt.Sprintf("/menu-recipes/%d", kopi.VariantID), recipe), http.StatusOK, "")

	used := func(source string) []string {
		t.Helper()
		query := fmt.Sprintf("/stock/usage?from=%s&to=%s&source=%s", day(0), day(0), source)
		var found []string
		for _, item := range apitest.Read[stock.StockUsage](t, cafe.dika.Send(http.MethodGet, query, nil)).Ingredients {
			found = append(found, fmt.Sprintf("%s %v", item.Name, item.Quantity))
		}
		return found
	}
	paid := apitest.Read[reservations.Reservation](t, cafe.tryPay(cafe.confirm(cafe.add(visit(day(1)))), "cash"))
	if got := used("reservations"); !slices.Equal(got, []string{"Susu 150"}) {
		t.Errorf("after paying, reservations used %v", got)
	}
	if got := used("cafe"); len(got) != 0 {
		t.Errorf("the café used %v", got)
	}

	apitest.Expect(t, cafe.tryCancelPayment(cafe.dika, paid), http.StatusOK, "")
	if got := used("reservations"); len(got) != 0 {
		t.Errorf("after taking the payment back, reservations used %v", got)
	}
}
