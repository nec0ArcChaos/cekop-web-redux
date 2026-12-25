package stock

import (
	"cmp"
	"context"
	"maps"
	"math"
	"slices"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
)

// What is sold takes its ingredients from the stock: a sales file when it is
// imported, a reservation when it is paid. That is written down with the
// recipes of that moment, so a recipe that changes later does not change what
// went before, unless those days are counted again.

// UsageSource says who used the ingredients.
type UsageSource string

const (
	UsedByCafe         UsageSource = "cafe"
	UsedByReservations UsageSource = "reservations"
)

func (UsageSource) Schema(huma.Registry) *huma.Schema {
	return &huma.Schema{Type: huma.TypeString, Enum: []any{string(UsedByCafe), string(UsedByReservations)}}
}

// StockUsage is what was used from one date to another.
type StockUsage struct {
	From          string              `json:"from" format:"date"`
	To            string              `json:"to" format:"date"`
	Cost          int64               `json:"cost" doc:"What all of it was worth, in rupiah"`
	Cafe          int64               `json:"cafe" doc:"What the café used was worth, in rupiah"`
	Reservations  int64               `json:"reservations" doc:"What reservations used was worth, in rupiah"`
	Ingredients   []UsedIngredient    `json:"ingredients" doc:"The most costly first"`
	WithoutRecipe []SoldWithoutRecipe `json:"withoutRecipe" doc:"What was sold but took nothing from the stock, the most first"`
}

type UsedIngredient struct {
	IngredientID int64     `json:"ingredientId"`
	Name         string    `json:"name"`
	Unit         StockUnit `json:"unit"`
	Quantity     float64   `json:"quantity"`
	Cost         int64     `json:"cost" doc:"In rupiah, at what it cost on average when it was used"`
	Unpriced     bool      `json:"unpriced,omitempty" doc:"Some of it was used before it was ever bought, which counts as Rp0"`
}

// SoldWithoutRecipe is something that was sold but took nothing from the stock:
// it is not on the menu, or had no recipe when it was counted.
type SoldWithoutRecipe struct {
	Source    UsageSource `json:"source"`
	VariantID int64       `json:"variantId,omitempty" doc:"Missing for what is not on the menu"`
	Code      string      `json:"code"`
	Name      string      `json:"name"`
	Quantity  int64       `json:"quantity"`
	HasRecipe bool        `json:"hasRecipe" doc:"It has a recipe now. Counting those days again takes it in"`
}

type UsageRecountInput struct {
	From string `json:"from" format:"date"`
	To   string `json:"to" format:"date" doc:"The last day"`
}

// UsageRecount says what was counted again.
type UsageRecount struct {
	Sales        int `json:"sales" doc:"How many sales files"`
	Reservations int `json:"reservations" doc:"How many paid reservations"`
}

// sold is how many of an item on the menu something has.
type sold struct {
	variantID int64
	quantity  int64
}

// counter works out what is sold takes from the stock, with the recipes as
// they are now.
type counter struct {
	catalog catalog
	recipes menuRecipes
}

func newCounter(ctx context.Context, queries *dbgen.Queries) (counter, error) {
	c, err := loadCatalog(ctx, queries)
	if err != nil {
		return counter{}, err
	}
	recipes, err := loadMenuRecipes(ctx, queries)
	return counter{catalog: c, recipes: recipes}, err
}

// UseForSale writes down what a sales file takes from the stock. It runs in the
// transaction that saves the file.
func UseForSale(ctx context.Context, queries *dbgen.Queries, saleID int64) error {
	k, err := newCounter(ctx, queries)
	if err != nil {
		return err
	}
	return k.countSale(ctx, queries, saleID)
}

// UseForReservation writes down what a reservation takes from the stock. It
// runs in the transaction that writes down the payment.
func UseForReservation(ctx context.Context, queries *dbgen.Queries, reservationID int64) error {
	k, err := newCounter(ctx, queries)
	if err != nil {
		return err
	}
	return k.countReservation(ctx, queries, reservationID)
}

// ReturnReservation puts back what a reservation took, when its payment is
// taken back.
func ReturnReservation(ctx context.Context, queries *dbgen.Queries, reservationID int64) error {
	return queries.DeleteReservationUsage(ctx, reservationID)
}

func (k counter) countSale(ctx context.Context, queries *dbgen.Queries, saleID int64) error {
	if err := queries.DeleteSaleUsage(ctx, saleID); err != nil {
		return err
	}
	rows, err := queries.ListSoldVariants(ctx, saleID)
	if err != nil {
		return err
	}
	items := make([]sold, len(rows))
	for i, row := range rows {
		items[i] = sold{row.VariantID, row.Quantity}
	}
	return k.save(ctx, queries, &saleID, nil, items)
}

func (k counter) countReservation(ctx context.Context, queries *dbgen.Queries, reservationID int64) error {
	if err := queries.DeleteReservationUsage(ctx, reservationID); err != nil {
		return err
	}
	rows, err := queries.ListReservationVariants(ctx, reservationID)
	if err != nil {
		return err
	}
	items := make([]sold, len(rows))
	for i, row := range rows {
		items[i] = sold{row.VariantID, row.Quantity}
	}
	return k.save(ctx, queries, nil, &reservationID, items)
}

// save writes down what the items take, for a sales file or a reservation.
// What has no recipe takes nothing.
func (k counter) save(ctx context.Context, queries *dbgen.Queries, saleID, reservationID *int64, items []sold) error {
	var rows []dbgen.AddStockUsageParams
	for _, item := range items {
		recipe, found := k.recipes[item.variantID]
		if !found {
			continue
		}
		takes := map[int64]float64{}
		k.catalog.expand(recipe, float64(item.quantity), takes)
		for _, ingredientID := range slices.Sorted(maps.Keys(takes)) {
			if quantity := round(takes[ingredientID]); quantity > 0 {
				rows = append(rows, dbgen.AddStockUsageParams{
					SaleID:        saleID,
					ReservationID: reservationID,
					VariantID:     item.variantID,
					IngredientID:  ingredientID,
					Quantity:      quantity,
				})
			}
		}
	}
	if len(rows) == 0 {
		return nil
	}
	_, err := queries.AddStockUsage(ctx, rows)
	return err
}

// recount counts what was sold from one date to another again, with the
// recipes as they are now, such as after the missing ones were added.
func (s *Service) recount(ctx context.Context, by auth.User, input UsageRecountInput) (UsageRecount, error) {
	first, last, err := checkPeriod(input.From, input.To)
	if err != nil {
		return UsageRecount{}, err
	}
	var done UsageRecount
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockRecipes(ctx); err != nil {
			return err
		}
		sales, err := queries.LockSalesBetween(ctx, dbgen.LockSalesBetweenParams{FirstDay: first, LastDay: last})
		if err != nil {
			return err
		}
		reservations, err := queries.LockPaidReservationsBetween(ctx, dbgen.LockPaidReservationsBetweenParams{FirstDay: first, LastDay: last})
		if err != nil {
			return err
		}
		k, err := newCounter(ctx, queries)
		if err != nil {
			return err
		}
		for _, id := range sales {
			if err := k.countSale(ctx, queries, id); err != nil {
				return err
			}
		}
		for _, id := range reservations {
			if err := k.countReservation(ctx, queries, id); err != nil {
				return err
			}
		}
		done = UsageRecount{Sales: len(sales), Reservations: len(reservations)}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "stock_usage.recounted",
			Details: map[string]any{
				"from":         input.From,
				"to":           input.To,
				"sales":        done.Sales,
				"reservations": done.Reservations,
			},
		})
	})
	return done, err
}

// usage returns what was used from one date to another, by the café, by
// reservations, or by both when the source is empty.
func (s *Service) usage(ctx context.Context, from, to string, source UsageSource) (StockUsage, error) {
	first, last, err := checkPeriod(from, to)
	if err != nil {
		return StockUsage{}, err
	}
	c, err := loadCatalog(ctx, s.queries)
	if err != nil {
		return StockUsage{}, err
	}
	ledger, err := loadLedger(ctx, s.queries, nil)
	if err != nil {
		return StockUsage{}, err
	}

	report := StockUsage{From: from, To: to, Ingredients: []UsedIngredient{}, WithoutRecipe: []SoldWithoutRecipe{}}
	// By name, so that what cost the same stays in that order.
	for _, ingredient := range c.ingredients {
		used := UsedIngredient{IngredientID: ingredient.ID, Name: ingredient.Name, Unit: StockUnit(ingredient.Unit)}
		var cafe, reservations float64
		for _, done := range ledger[ingredient.ID] {
			if done.kind != kindUsed || done.day < from || done.day > to || !source.has(done) {
				continue
			}
			used.Quantity += done.quantity
			used.Unpriced = used.Unpriced || done.unpriced
			if done.reservation {
				reservations += done.cost
			} else {
				cafe += done.cost
			}
		}
		if used.Quantity == 0 {
			continue
		}
		used.Quantity = round(used.Quantity)
		used.Cost = rupiah(cafe) + rupiah(reservations)
		report.Cafe += rupiah(cafe)
		report.Reservations += rupiah(reservations)
		report.Ingredients = append(report.Ingredients, used)
	}
	report.Cost = report.Cafe + report.Reservations
	slices.SortStableFunc(report.Ingredients, func(a, b UsedIngredient) int { return cmp.Compare(b.Cost, a.Cost) })

	rows, err := s.queries.ListSoldWithoutUsage(ctx, dbgen.ListSoldWithoutUsageParams{FirstDay: first, LastDay: last})
	if err != nil {
		return StockUsage{}, err
	}
	for _, row := range rows {
		item := SoldWithoutRecipe{
			Source:    UsedByCafe,
			VariantID: valueOf(row.VariantID),
			Code:      row.Code,
			Name:      row.Name,
			Quantity:  row.Quantity,
			HasRecipe: row.HasRecipe,
		}
		if row.Reservation {
			item.Source = UsedByReservations
		}
		if source == "" || item.Source == source {
			report.WithoutRecipe = append(report.WithoutRecipe, item)
		}
	}
	return report, nil
}

// has reports whether a step was taken by this source. An empty source has
// them all.
func (source UsageSource) has(done step) bool {
	switch source {
	case UsedByCafe:
		return !done.reservation
	case UsedByReservations:
		return done.reservation
	}
	return true
}

// rupiah rounds an amount of money to whole rupiah.
func rupiah(amount float64) int64 {
	return int64(math.Round(amount))
}
