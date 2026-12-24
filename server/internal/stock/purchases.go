package stock

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var (
	errPurchaseNotFound  = apierror.New(http.StatusNotFound, "Belanja ini tidak ditemukan.")
	errPurchaseChanged   = apierror.New(http.StatusConflict, "Belanja ini baru saja diubah orang lain. Cek lagi isinya, lalu ulangi.")
	errPurchaseCancelled = apierror.New(http.StatusConflict, "Belanja ini sudah dibatalkan.")
)

// StockPurchase is what was bought of one ingredient.
type StockPurchase struct {
	ID           int64                   `json:"id"`
	Version      int32                   `json:"version" doc:"Goes up with every change. Send it along to make the next one"`
	Date         string                  `json:"date" format:"date"`
	IngredientID int64                   `json:"ingredientId"`
	Ingredient   string                  `json:"ingredient" doc:"The name of the ingredient"`
	Unit         StockUnit               `json:"unit"`
	Quantity     float64                 `json:"quantity"`
	Price        int64                   `json:"price" doc:"What all of it cost, in rupiah"`
	Opening      bool                    `json:"opening" doc:"What was there already when the café started keeping stock. It is not money spent"`
	Shop         string                  `json:"shop" doc:"Can be empty"`
	Note         string                  `json:"note" doc:"Can be empty"`
	AddedBy      string                  `json:"addedBy" doc:"Name of the employee who wrote it down"`
	AddedAt      time.Time               `json:"addedAt"`
	Cancelled    *StockPurchaseCancelled `json:"cancelled,omitempty" doc:"Missing unless it no longer counts"`
}

// StockPurchaseCancelled says who cancelled a purchase, and why.
type StockPurchaseCancelled struct {
	By     string    `json:"by"`
	At     time.Time `json:"at"`
	Reason string    `json:"reason"`
}

// StockPurchaseInput is one trip to the shop, or the stock there was when the
// café started keeping it.
type StockPurchaseInput struct {
	Date    string              `json:"date" format:"date" doc:"When it was bought. Today at the latest"`
	Opening bool                `json:"opening,omitempty" doc:"What was there already when the café started keeping stock. It is not money spent"`
	Shop    string              `json:"shop,omitempty" maxLength:"100" doc:"Where it was bought. Can be empty"`
	Note    string              `json:"note,omitempty" maxLength:"200" doc:"Can be empty"`
	Lines   []StockPurchaseLine `json:"lines" minItems:"1" maxItems:"50"`
}

type StockPurchaseLine struct {
	IngredientID int64   `json:"ingredientId"`
	Quantity     float64 `json:"quantity" exclusiveMinimum:"0" maximum:"10000000" doc:"In the unit of the ingredient"`
	Price        int64   `json:"price" minimum:"0" maximum:"10000000000" doc:"What all of it cost, in rupiah"`
}

type StockPurchaseCancellation struct {
	Version int32  `json:"version" doc:"Of the purchase as the user saw it"`
	Reason  string `json:"reason" maxLength:"200"`
}

// purchases returns what was bought from one date to another, the newest
// first. The cancelled ones are there too, so that it is clear what happened.
func (s *Service) purchases(ctx context.Context, from, to string) ([]StockPurchase, error) {
	first, last, err := checkPeriod(from, to)
	if err != nil {
		return nil, err
	}
	return findPurchases(ctx, s.queries, dbgen.FindStockPurchasesParams{From: &first, To: &last})
}

func getPurchase(ctx context.Context, queries *dbgen.Queries, id int64) (StockPurchase, error) {
	found, err := findPurchases(ctx, queries, dbgen.FindStockPurchasesParams{ID: &id})
	if err != nil {
		return StockPurchase{}, err
	}
	if len(found) == 0 {
		return StockPurchase{}, errPurchaseNotFound
	}
	return found[0], nil
}

func findPurchases(ctx context.Context, queries *dbgen.Queries, filter dbgen.FindStockPurchasesParams) ([]StockPurchase, error) {
	rows, err := queries.FindStockPurchases(ctx, filter)
	if err != nil {
		return nil, err
	}
	purchases := make([]StockPurchase, len(rows))
	for i, row := range rows {
		bought := row.StockPurchase
		purchases[i] = StockPurchase{
			ID:           bought.ID,
			Version:      bought.Version,
			Date:         wib.Date(bought.Day),
			IngredientID: bought.IngredientID,
			Ingredient:   row.Ingredient,
			Unit:         StockUnit(row.Unit),
			Quantity:     bought.Quantity,
			Price:        bought.Price,
			Opening:      bought.Opening,
			Shop:         bought.Shop,
			Note:         bought.Note,
			AddedBy:      row.AddedByName,
			AddedAt:      bought.AddedAt,
		}
		if bought.CancelledAt != nil {
			purchases[i].Cancelled = &StockPurchaseCancelled{
				By:     valueOf(row.CancelledByName),
				At:     *bought.CancelledAt,
				Reason: valueOf(bought.CancelReason),
			}
		}
	}
	return purchases, nil
}

// addPurchases writes down every line as a purchase of its own, so that one
// that was wrong can be cancelled without the others.
func (s *Service) addPurchases(ctx context.Context, by auth.User, input StockPurchaseInput) ([]StockPurchase, error) {
	day, err := checkDate("date", input.Date)
	if err != nil {
		return nil, err
	}
	var added []StockPurchase
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		c, err := loadCatalog(ctx, queries)
		if err != nil {
			return err
		}
		ids := make([]int64, len(input.Lines))
		for i, line := range input.Lines {
			ingredient, ok := c.ingredient[line.IngredientID]
			if !ok {
				return apierror.Invalid(fmt.Sprintf("lines[%d].ingredientId", i), "Pilih bahannya.")
			}
			if !ingredient.Active {
				return apierror.Invalid(fmt.Sprintf("lines[%d].ingredientId", i), "Bahan ini tidak bisa dipilih lagi.")
			}
			quantity := round(line.Quantity)
			if quantity <= 0 {
				return apierror.Invalid(fmt.Sprintf("lines[%d].quantity", i), "Harus lebih dari 0.")
			}
			ids[i], err = queries.AddStockPurchase(ctx, dbgen.AddStockPurchaseParams{
				Day:          day,
				IngredientID: ingredient.ID,
				Quantity:     quantity,
				Price:        line.Price,
				Opening:      input.Opening,
				Shop:         oneLine(input.Shop),
				Note:         oneLine(input.Note),
				AddedBy:      by.ID,
			})
			if err != nil {
				return err
			}
			details := map[string]any{
				"date":       input.Date,
				"ingredient": ingredient.Name,
				"quantity":   fmt.Sprintf("%s %s", formatAmount(quantity), ingredient.Unit),
				"price":      line.Price,
			}
			if input.Opening {
				details["opening"] = true
			}
			err = changelog.Add(ctx, queries, changelog.Entry{
				EmployeeID: by.ID,
				Action:     "stock_purchase.added",
				SubjectID:  ids[i],
				Details:    details,
			})
			if err != nil {
				return err
			}
		}
		that, err := findPurchases(ctx, queries, dbgen.FindStockPurchasesParams{From: &day, To: &day})
		if err != nil {
			return err
		}
		added = make([]StockPurchase, len(ids))
		for i, id := range ids {
			added[i] = that[slices.IndexFunc(that, func(p StockPurchase) bool { return p.ID == id })]
		}
		return nil
	})
	return added, err
}

// cancelPurchase is for a purchase that was wrong. It is kept for the record,
// and no longer counts.
func (s *Service) cancelPurchase(ctx context.Context, by auth.User, id int64, input StockPurchaseCancellation) (StockPurchase, error) {
	reason := oneLine(input.Reason)
	if reason == "" {
		return StockPurchase{}, apierror.Invalid("reason", "Wajib diisi.")
	}
	var after StockPurchase
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockStockPurchase(ctx, id); err != nil {
			return err
		}
		before, err := getPurchase(ctx, queries, id)
		if err != nil {
			return err
		}
		if before.Version != input.Version {
			return errPurchaseChanged
		}
		if before.Cancelled != nil {
			return errPurchaseCancelled
		}
		err = queries.CancelStockPurchase(ctx, dbgen.CancelStockPurchaseParams{ID: id, CancelledBy: &by.ID, CancelReason: &reason})
		if err != nil {
			return err
		}
		err = changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "stock_purchase.cancelled",
			SubjectID:  id,
			Details: map[string]any{
				"date":       before.Date,
				"ingredient": before.Ingredient,
				"price":      before.Price,
				"reason":     reason,
			},
		})
		if err != nil {
			return err
		}
		after, err = getPurchase(ctx, queries, id)
		return err
	})
	return after, err
}
