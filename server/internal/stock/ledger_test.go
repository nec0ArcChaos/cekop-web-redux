package stock

import (
	"fmt"
	"math"
	"reflect"
	"testing"
)

func buy(day string, id int64, quantity float64, price int64) movement {
	return movement{kind: kindBought, day: day, id: id, quantity: quantity, price: price}
}

func use(day string, id int64, quantity float64) movement {
	return movement{kind: kindUsed, day: day, id: id, quantity: quantity}
}

// near compares rupiah, which can have a tiny rest after dividing.
func near(got, want float64) bool { return math.Abs(got-want) < 0.000001 }

func expectLevel(t *testing.T, got level, quantity, average float64, value int64) {
	t.Helper()
	if got.quantity != quantity || !near(got.average, average) || got.value() != value {
		t.Errorf("got %v left at %v a unit, worth %d, want %v at %v, worth %d",
			got.quantity, got.average, got.value(), quantity, average, value)
	}
}

func TestAveragePrice(t *testing.T) {
	steps := replay([]movement{
		buy("2026-12-01", 1, 1000, 100_000),
		buy("2026-12-05", 2, 1000, 120_000),
		use("2026-12-06", 3, 500),
		// Given away: it makes the rest cheaper.
		buy("2026-12-07", 4, 500, 0),
	})
	expectLevel(t, steps[0].after, 1000, 100, 100_000)
	expectLevel(t, steps[1].after, 2000, 110, 220_000)
	if !near(steps[2].cost, 55_000) {
		t.Errorf("using 500 at 110 cost %v", steps[2].cost)
	}
	expectLevel(t, steps[2].after, 1500, 110, 165_000)
	expectLevel(t, steps[3].after, 2000, 82.5, 165_000)
}

func TestBoughtComesFirstOnTheSameDay(t *testing.T) {
	steps := replay([]movement{
		use("2026-12-01", 1, 200),
		buy("2026-12-01", 2, 1000, 100_000),
	})
	if steps[0].kind != kindBought {
		t.Fatalf("the use came first: %+v", steps)
	}
	if !near(steps[1].cost, 20_000) || steps[1].unpriced {
		t.Errorf("using 200 at 100 cost %v", steps[1].cost)
	}
	expectLevel(t, steps[1].after, 800, 100, 80_000)
}

func TestOrderOfRecords(t *testing.T) {
	steps := replay([]movement{
		buy("2026-12-03", 9, 10, 30),
		buy("2026-12-01", 5, 10, 10),
		buy("2026-12-03", 7, 10, 20),
	})
	for i, id := range []int64{5, 7, 9} {
		if steps[i].id != id {
			t.Errorf("step %d is record %d, want %d", i, steps[i].id, id)
		}
	}
	expectLevel(t, steps[2].after, 30, 2, 60)
}

func TestCafeComesBeforeReservations(t *testing.T) {
	steps := replay([]movement{
		{kind: kindUsed, day: "2026-12-03", reservation: true, id: 1, quantity: 5},
		use("2026-12-03", 2, 5),
		buy("2026-12-03", 3, 10, 100),
	})
	var order []string
	for _, done := range steps {
		order = append(order, fmt.Sprintf("%d %v %d", done.kind, done.reservation, done.id))
	}
	if want := []string{"0 false 3", "1 false 2", "1 true 1"}; !reflect.DeepEqual(order, want) {
		t.Errorf("went in the order %v, want %v", order, want)
	}
}

func TestMoreUsedThanBought(t *testing.T) {
	steps := replay([]movement{
		buy("2026-12-01", 1, 100, 1_000),
		use("2026-12-02", 2, 150),
		buy("2026-12-03", 3, 100, 1_200),
	})
	if !near(steps[1].cost, 1_500) {
		t.Errorf("using 150 at 10 cost %v", steps[1].cost)
	}
	// What is missing is worth nothing.
	expectLevel(t, steps[1].after, -50, 10, 0)
	// What was missing is made up for at the new price.
	expectLevel(t, steps[2].after, 50, 12, 600)
}

func TestUsedBeforeItWasBought(t *testing.T) {
	steps := replay([]movement{
		use("2026-12-01", 1, 100),
		buy("2026-12-03", 2, 1000, 50_000),
	})
	if !near(steps[0].cost, 5_000) || steps[0].unpriced {
		t.Errorf("it costs the price it was bought at later, got %v", steps[0].cost)
	}
	if steps[0].after.priced {
		t.Error("the price is not known yet on the first day")
	}
	expectLevel(t, levelOn(steps, "2026-12-02"), -100, 0, 0)
	expectLevel(t, levelOn(steps, "2026-12-03"), 900, 50, 45_000)
}

func TestNeverBought(t *testing.T) {
	steps := replay([]movement{use("2026-12-01", 1, 10)})
	if steps[0].cost != 0 || !steps[0].unpriced {
		t.Errorf("got cost %v, unpriced %v", steps[0].cost, steps[0].unpriced)
	}
}

func TestLevelOn(t *testing.T) {
	steps := replay([]movement{
		buy("2026-12-05", 1, 10, 100),
		buy("2026-12-10", 2, 10, 100),
	})
	expectLevel(t, levelOn(steps, "2026-12-04"), 0, 0, 0)
	expectLevel(t, levelOn(steps, "2026-12-05"), 10, 10, 100)
	expectLevel(t, levelOn(steps, "2026-12-09"), 10, 10, 100)
	expectLevel(t, levelOn(steps, "2026-12-31"), 20, 10, 200)
	expectLevel(t, levelOn(nil, "2026-12-31"), 0, 0, 0)
}

func TestQuantitiesKeepThreeDecimals(t *testing.T) {
	steps := replay([]movement{
		buy("2026-12-01", 1, 0.1, 1),
		buy("2026-12-01", 2, 0.2, 2),
		use("2026-12-01", 3, 0.3),
	})
	if got := steps[1].after.quantity; got != 0.3 {
		t.Errorf("0.1 + 0.2 = %v", got)
	}
	if got := steps[2].after.quantity; got != 0 {
		t.Errorf("0.3 - 0.3 = %v", got)
	}
}
