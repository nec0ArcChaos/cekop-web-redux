package orders_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/orders"
)

func cancel(by apitest.Device, id string, input orders.CancellationInput) apitest.Response {
	return by.Send(http.MethodPut, "/orders/"+id+"/cancellation", input)
}

// today describes the list of orders.
func (c cafe) today() []string {
	c.t.Helper()
	var today []string
	for _, order := range apitest.Read[[]orders.Order](c.t, c.sari.Send(http.MethodGet, "/orders", nil)) {
		text := fmt.Sprintf("#%d %s %d of %d", order.Number, order.MadeBy, order.Total, order.CashReceived)
		if by := order.Cancellation; by != nil {
			text += fmt.Sprintf(", cancelled by %s: %s", by.By, by.Reason)
		}
		today = append(today, text)
	}
	return today
}

func (c cafe) expectToday(want ...string) {
	c.t.Helper()
	if got := c.today(); !slices.Equal(got, want) {
		c.t.Errorf("today %q, want %q", got, want)
	}
}

func TestCancel(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	later := cafe.order()
	later.Number = 2
	apitest.Expect(t, add(cafe.sari, first, cafe.order()), http.StatusNoContent, "")
	apitest.Expect(t, add(cafe.dika, second, later), http.StatusNoContent, "")
	list := apitest.Read[[]orders.Order](t, cafe.sari.Send(http.MethodGet, "/orders", nil))
	if len(list) != 2 || list[1].ID != first || list[1].CustomerName != "Rina" || len(list[1].Items) != 2 {
		t.Errorf("list %+v", list)
	}

	apitest.Expect(t, cancel(cafe.sari, first, orders.CancellationInput{Reason: " "}), http.StatusUnprocessableEntity, "Wajib diisi")
	apitest.Expect(t, cancel(cafe.sari, strings.Replace(first, "1", "9", 1), orders.CancellationInput{Reason: "Salah"}), http.StatusNotFound, "tidak ada")
	cafe.expectToday("#2 Dika 52500 of 100000", "#1 Sari 52500 of 100000")

	// The POS sends it again if it got no answer, and two people can be at it.
	for _, answer := range cafe.AtOnce("orders", func() apitest.Response {
		return cancel(cafe.sari, first, orders.CancellationInput{Reason: " Salah pesan "})
	}) {
		apitest.Expect(t, answer, http.StatusNoContent, "")
	}
	apitest.Expect(t, cancel(cafe.dika, first, orders.CancellationInput{Reason: "Lain"}), http.StatusNoContent, "")
	// Nor does sending the order again bring it back.
	apitest.Expect(t, add(cafe.sari, first, cafe.order()), http.StatusNoContent, "")
	cafe.expectToday("#2 Dika 52500 of 100000", "#1 Sari 52500 of 100000, cancelled by Sari: Salah pesan")

	var id int64
	if err := cafe.DB.QueryRow(t.Context(), "SELECT id FROM orders WHERE uuid = $1", first).Scan(&id); err != nil {
		t.Fatal(err)
	}
	want := []string{fmt.Sprintf(`sari order.cancelled {"total": 52500, "reason": "Salah pesan", "sentBy": %d}`, cafe.sari.UserID())}
	if got := cafe.ChangeLog("order", id); !slices.Equal(got, want) {
		t.Errorf("change log = %q, want %q", got, want)
	}

	// Its number is on a receipt, so it is not used again.
	got := apitest.Read[orders.Today](t, cafe.sari.Send(http.MethodGet, "/orders/today", nil))
	if got.LastNumber != 2 {
		t.Errorf("last number %d, want 2", got.LastNumber)
	}
}

// A cancellation can wait on the tablet until the next day, when someone else is
// logged in there.
func TestCancelWhileOffline(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	yesterday := cafe.order()
	yesterday.MadeAt = time.Now().AddDate(0, 0, -1)
	for _, id := range []string{first, second} {
		apitest.Expect(t, add(cafe.dika, id, yesterday), http.StatusNoContent, "")
	}
	input := orders.CancellationInput{Reason: "Salah pesan", By: cafe.sari.UserID(), At: yesterday.MadeAt.Add(time.Second)}
	bayu := cafe.AddEmployee("Bayu", "Penjaga")

	missing := input
	missing.By = 999
	apitest.Expect(t, cancel(bayu, first, missing), http.StatusUnprocessableEntity, "tidak dikenal")
	apitest.Expect(t, cancel(bayu, first, input), http.StatusNoContent, "")

	var by string
	var at time.Time
	err := cafe.DB.QueryRow(t.Context(), "SELECT e.username, o.cancelled_at FROM orders o JOIN employees e ON e.id = o.cancelled_by WHERE o.uuid = $1", first).Scan(&by, &at)
	if err != nil {
		t.Fatal(err)
	}
	if by != "sari" || at.Sub(input.At).Abs() > time.Millisecond {
		t.Errorf("cancelled by %s at %s, want sari at %s", by, at, input.At)
	}

	// Who cancelled it took no orders.
	cafe.Exec("INSERT INTO roles (name, permissions) VALUES ('Gudang', '{products}')")
	input.By = cafe.AddEmployee("Cici", "Gudang").UserID()
	apitest.Expect(t, cancel(bayu, second, input), http.StatusForbidden, "tidak punya akses")
}

func TestCancelEarlierDay(t *testing.T) {
	t.Parallel()
	cafe := open(t)
	cafe.Exec("INSERT INTO roles (name, permissions) VALUES ('Pembukuan', '{sales,sales_reports}'), ('Gudang', '{products}')")
	yesterday := cafe.order()
	yesterday.MadeAt = time.Now().AddDate(0, 0, -1)
	apitest.Expect(t, add(cafe.sari, first, yesterday), http.StatusNoContent, "")
	cafe.expectToday()

	input := orders.CancellationInput{Reason: "Salah pesan"}
	apitest.Expect(t, cancel(cafe.sari, first, input), http.StatusForbidden, "cuma bisa dibatalkan di back office")
	// Nor by saying that the owner did it.
	asDika := input
	asDika.By = cafe.dika.UserID()
	apitest.Expect(t, cancel(cafe.sari, first, asDika), http.StatusForbidden, "cuma bisa dibatalkan di back office")
	apitest.Expect(t, cancel(cafe.AddEmployee("Cici", "Gudang"), first, input), http.StatusForbidden, "tidak punya akses")

	// Whoever sees the reports does not have to take orders.
	books := cafe.AddEmployee("Bayu", "Pembukuan")
	apitest.Expect(t, books.Send(http.MethodGet, "/orders", nil), http.StatusForbidden, "tidak punya akses")
	apitest.Expect(t, cancel(books, first, input), http.StatusNoContent, "")
}
