package stock

import (
	"context"
	"math"
	"slices"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// StockLevel is what is left of one ingredient at the end of a day.
type StockLevel struct {
	IngredientID int64    `json:"ingredientId"`
	Quantity     float64  `json:"quantity" doc:"Below 0 when more was used than was written down as bought"`
	AveragePrice *float64 `json:"averagePrice,omitempty" doc:"What one unit cost, on average, in rupiah. Missing until it is bought"`
	Value        int64    `json:"value" doc:"What is left is worth, in rupiah. What is missing is worth nothing"`
	DaysLeft     *float64 `json:"daysLeft,omitempty" doc:"How many days of selling what is left lasts, going by the last 14 days. Missing when nothing is left or nothing was used"`
}

type StockOverview struct {
	Date   string       `json:"date" format:"date"`
	Value  int64        `json:"value" doc:"What all of it is worth, in rupiah"`
	Levels []StockLevel `json:"levels" doc:"One for every ingredient, also the ones that are switched off, by name"`
}

// StockMovementKind says what changed the stock of an ingredient.
type StockMovementKind string

const (
	MovementPurchase    StockMovementKind = "purchase"
	MovementOpening     StockMovementKind = "opening"
	MovementSale        StockMovementKind = "sale"
	MovementReservation StockMovementKind = "reservation"
)

func (StockMovementKind) Schema(huma.Registry) *huma.Schema {
	return &huma.Schema{Type: huma.TypeString, Enum: []any{
		string(MovementPurchase), string(MovementOpening), string(MovementSale), string(MovementReservation),
	}}
}

// StockMovement is one record that changed the stock of an ingredient.
type StockMovement struct {
	Date          string            `json:"date" format:"date"`
	Kind          StockMovementKind `json:"kind"`
	Quantity      float64           `json:"quantity" doc:"What came in, or what went out as a negative number"`
	Amount        int64             `json:"amount" doc:"In rupiah: what was paid for what came in, or what went out was worth"`
	Unpriced      bool              `json:"unpriced,omitempty" doc:"It went out before the ingredient was ever bought, so it counts as Rp0"`
	PurchaseID    int64             `json:"purchaseId,omitempty"`
	ReservationID int64             `json:"reservationId,omitempty"`
	Balance       float64           `json:"balance" doc:"What was left after it"`
}

type IngredientHistory struct {
	Before    float64         `json:"before" doc:"What was left at the end of the day before the first day"`
	After     float64         `json:"after" doc:"What was left at the end of the last day"`
	Movements []StockMovement `json:"movements" doc:"The newest first"`
}

// overview returns what is left of every ingredient at the end of a day.
func (s *Service) overview(ctx context.Context, date string) (StockOverview, error) {
	if date == "" {
		date = wib.Date(time.Now())
	}
	last, err := time.Parse(time.DateOnly, date)
	if err != nil {
		return StockOverview{}, apierror.Invalid("date", "Bukan tanggal.")
	}
	c, err := loadCatalog(ctx, s.queries)
	if err != nil {
		return StockOverview{}, err
	}
	ledger, err := loadLedger(ctx, s.queries, nil)
	if err != nil {
		return StockOverview{}, err
	}
	since := last.AddDate(0, 0, 1-daysLooked).Format(time.DateOnly)
	selling := sellingDays(ledger, since, date)
	overview := StockOverview{Date: date, Levels: make([]StockLevel, len(c.ingredients))}
	for i, ingredient := range c.ingredients {
		steps := ledger[ingredient.ID]
		overview.Levels[i] = describeLevel(ingredient.ID, levelOn(steps, date))
		overview.Levels[i].DaysLeft = daysLeft(steps, since, date, selling)
		overview.Value += overview.Levels[i].Value
	}
	return overview, nil
}

// daysLooked is how far back what was used is looked at, to say how long what
// is left lasts.
const daysLooked = 14

// sellingDays counts the days from one date to another on which something was
// used.
func sellingDays(ledger map[int64][]step, since, until string) int {
	days := map[string]bool{}
	for _, steps := range ledger {
		for _, done := range steps {
			if done.kind == kindUsed && done.day >= since && done.day <= until {
				days[done.day] = true
			}
		}
	}
	return len(days)
}

// daysLeft returns how many days of selling what is left on the last day
// lasts, at what was used on a selling day on average.
func daysLeft(steps []step, since, until string, selling int) *float64 {
	used := 0.0
	for _, done := range steps {
		if done.kind == kindUsed && done.day >= since && done.day <= until {
			used += done.quantity
		}
	}
	left := levelOn(steps, until).quantity
	if used == 0 || left <= 0 {
		return nil
	}
	days := math.Floor(left / (used / float64(selling)))
	return &days
}

func describeLevel(ingredientID int64, now level) StockLevel {
	described := StockLevel{IngredientID: ingredientID, Quantity: now.quantity, Value: now.value()}
	if now.priced {
		described.AveragePrice = &now.average
	}
	return described
}

// history returns what changed the stock of an ingredient from one date to
// another.
func (s *Service) history(ctx context.Context, id int64, from, to string) (IngredientHistory, error) {
	first, _, err := checkPeriod(from, to)
	if err != nil {
		return IngredientHistory{}, err
	}
	if _, err := getIngredient(ctx, s.queries, id); err != nil {
		return IngredientHistory{}, err
	}
	ledger, err := loadLedger(ctx, s.queries, &id)
	if err != nil {
		return IngredientHistory{}, err
	}
	steps := ledger[id]
	history := IngredientHistory{
		Before:    levelOn(steps, wib.Date(first.AddDate(0, 0, -1))).quantity,
		After:     levelOn(steps, to).quantity,
		Movements: []StockMovement{},
	}
	for _, done := range steps {
		if done.day >= from && done.day <= to {
			history.Movements = append(history.Movements, describeStep(done))
		}
	}
	slices.Reverse(history.Movements)
	return history, nil
}

func describeStep(done step) StockMovement {
	moved := StockMovement{Date: done.day, Balance: done.after.quantity}
	switch {
	case done.kind == kindBought:
		moved.Kind = MovementPurchase
		if done.opening {
			moved.Kind = MovementOpening
		}
		moved.Quantity = done.quantity
		moved.Amount = done.price
		moved.PurchaseID = done.id
	case done.reservation:
		moved.Kind = MovementReservation
		moved.ReservationID = done.id
	default:
		moved.Kind = MovementSale
	}
	if done.kind == kindUsed {
		moved.Quantity = -done.quantity
		moved.Amount = rupiah(done.cost)
		moved.Unpriced = done.unpriced
	}
	return moved
}

// loadLedger works out the stock of one ingredient after each of its records,
// or of every ingredient when the id is nil.
func loadLedger(ctx context.Context, queries *dbgen.Queries, ingredientID *int64) (map[int64][]step, error) {
	purchases, err := queries.ListCountedPurchases(ctx, ingredientID)
	if err != nil {
		return nil, err
	}
	movements := map[int64][]movement{}
	for _, bought := range purchases {
		movements[bought.IngredientID] = append(movements[bought.IngredientID], movement{
			kind:     kindBought,
			day:      wib.Date(bought.Day),
			id:       bought.ID,
			quantity: bought.Quantity,
			price:    bought.Price,
			opening:  bought.Opening,
		})
	}
	used, err := queries.ListCountedUsage(ctx, ingredientID)
	if err != nil {
		return nil, err
	}
	for _, row := range used {
		movements[row.IngredientID] = append(movements[row.IngredientID], movement{
			kind:        kindUsed,
			day:         wib.Date(row.Day),
			reservation: row.Reservation,
			id:          row.SourceID,
			quantity:    round(row.Quantity),
		})
	}
	ledger := make(map[int64][]step, len(movements))
	for id, list := range movements {
		ledger[id] = replay(list)
	}
	return ledger, nil
}
