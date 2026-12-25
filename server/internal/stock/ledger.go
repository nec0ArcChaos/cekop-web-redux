package stock

import (
	"cmp"
	"slices"
	"strings"
)

// The stock of an ingredient is never saved. It is worked out again from all
// of its records, oldest first, so that a record that is written down late or
// cancelled is always counted right.

// movementKind says what changed the stock. Within one day the kinds come in
// this order: what was bought that day can be used that day.
type movementKind int

const (
	kindBought movementKind = iota
	kindUsed
)

// movement is one record that changes the stock of an ingredient.
type movement struct {
	kind movementKind
	day  string // such as "2026-12-24"
	// reservation is set for what a reservation used. The café comes first.
	reservation bool
	// id is the purchase's, the sales file's or the reservation's, which keeps
	// the order of one day.
	id int64
	// quantity is what came in or went out. It is never negative.
	quantity float64
	// price is what was paid for what was bought.
	price   int64
	opening bool
}

// level is the stock of an ingredient at one moment.
type level struct {
	quantity float64
	// average is what one unit of what was bought cost, weighted by quantity.
	// It is only known once something was bought.
	average float64
	priced  bool
}

// value is what is left is worth. What is missing is worth nothing.
func (l level) value() int64 {
	return rupiah(max(l.quantity, 0) * l.average)
}

// step is a movement with what it did to the stock.
type step struct {
	movement
	// cost is what was used was worth, in rupiah.
	cost float64
	// unpriced is set when something was used that was never bought, so its
	// cost is 0 until a purchase is written down.
	unpriced bool
	after    level
}

// replay works out the stock of one ingredient after each of its movements,
// which can come in any order.
func replay(movements []movement) []step {
	sorted := slices.Clone(movements)
	slices.SortFunc(sorted, func(a, b movement) int {
		return cmp.Or(
			strings.Compare(a.day, b.day),
			cmp.Compare(a.kind, b.kind),
			cmp.Compare(sourceOrder(a), sourceOrder(b)),
			cmp.Compare(a.id, b.id),
		)
	})
	// Something used before it was ever bought costs what it cost the first
	// time it was bought, also when that is written down afterwards.
	first := slices.IndexFunc(sorted, func(m movement) bool { return m.kind == kindBought })

	steps := make([]step, len(sorted))
	var now level
	for i, m := range sorted {
		done := step{movement: m}
		switch m.kind {
		case kindBought:
			if now.priced && now.quantity > 0 {
				now.average = (now.quantity*now.average + float64(m.price)) / (now.quantity + m.quantity)
			} else {
				// What was missing is made up for at this price.
				now.average = float64(m.price) / m.quantity
			}
			now.priced = true
			now.quantity = round(now.quantity + m.quantity)
		case kindUsed:
			switch {
			case now.priced:
				done.cost = m.quantity * now.average
			case first >= 0:
				done.cost = m.quantity * float64(sorted[first].price) / sorted[first].quantity
			default:
				done.unpriced = true
			}
			now.quantity = round(now.quantity - m.quantity)
		}
		done.after = now
		steps[i] = done
	}
	return steps
}

func sourceOrder(m movement) int {
	if m.reservation {
		return 1
	}
	return 0
}

// levelOn returns the stock at the end of a day.
func levelOn(steps []step, day string) level {
	last := level{}
	for _, done := range steps {
		if done.day > day {
			break
		}
		last = done.after
	}
	return last
}
