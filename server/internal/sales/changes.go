package sales

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var (
	errChanged  = apierror.New(http.StatusConflict, "Penjualan di tanggal ini baru saja diubah orang lain. Buka lagi halamannya, lalu ulangi.")
	errNotThere = apierror.New(http.StatusNotFound, "Belum ada penjualan di tanggal ini.")
)

// The next two change a day. The version is the one on the user's screen,
// because two people can fill in the same day.

type SalesInput struct {
	Version int32           `json:"version"`
	Items   []SoldItemInput `json:"items" maxItems:"2000" doc:"All that was sold. Something that is missing, or 0, was not"`
}

type SoldItemInput struct {
	VariantID int64 `json:"variantId"`
	Quantity  int32 `json:"quantity" minimum:"0" maximum:"9999"`
}

type SalesCancellation struct {
	Version int32  `json:"version"`
	Reason  string `json:"reason" maxLength:"200"`
}

// save records what was sold on a day, or corrects it.
func (s *Service) save(ctx context.Context, by auth.User, date string, input SalesInput) error {
	return s.change(ctx, by, date, input.Version, func(queries *dbgen.Queries, before DaySales) error {
		if before.POS != nil {
			return errFromPOS
		}
		if before.Sale == nil {
			items, err := withPrices(ctx, queries, nil, input.Items)
			if err != nil {
				return err
			}
			return addSale(ctx, queries, by, before, items)
		}
		items, err := withPrices(ctx, queries, before.Sale.Items, input.Items)
		if err != nil {
			return err
		}
		return editSale(ctx, queries, by, before, items)
	})
}

func addSale(ctx context.Context, queries *dbgen.Queries, by auth.User, before DaySales, items []SoldItem) error {
	day, err := wib.At(before.Date, "00:00")
	if err != nil {
		return err
	}
	id, err := queries.AddSale(ctx, dbgen.AddSaleParams{Day: day, SavedBy: by.ID, Version: before.Version + 1})
	if err != nil {
		return err
	}
	if err := addItems(ctx, queries, id, items); err != nil {
		return err
	}
	quantity, total := sum(items)
	return changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "sales.added",
		SubjectID:  id,
		Details:    map[string]any{"date": before.Date, "quantity": quantity, "total": total},
	})
}

func editSale(ctx context.Context, queries *dbgen.Queries, by auth.User, before DaySales, items []SoldItem) error {
	changes := compare(before.Sale.Items, items)
	if len(changes) == 0 {
		return nil
	}
	id := before.Sale.ID
	if err := queries.EditSale(ctx, dbgen.EditSaleParams{ID: id, SavedBy: by.ID}); err != nil {
		return err
	}
	if err := queries.DeleteSaleItems(ctx, id); err != nil {
		return err
	}
	if err := addItems(ctx, queries, id, items); err != nil {
		return err
	}
	return changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "sales.edited",
		SubjectID:  id,
		Details:    map[string]any{"date": before.Date, "changes": changes},
	})
}

func addItems(ctx context.Context, queries *dbgen.Queries, saleID int64, items []SoldItem) error {
	rows := make([]dbgen.AddSaleItemsParams, len(items))
	for i, item := range items {
		rows[i] = dbgen.AddSaleItemsParams{
			SaleID:    saleID,
			VariantID: item.VariantID,
			Quantity:  item.Quantity,
			Price:     item.Price,
		}
	}
	_, err := queries.AddSaleItems(ctx, rows)
	return err
}

// withPrices returns what was sold, with what each item costs. The ones that were
// recorded before keep their price, even if the product has another one by now.
func withPrices(ctx context.Context, queries *dbgen.Queries, before []SoldItem, input []SoldItemInput) ([]SoldItem, error) {
	ids := make([]int64, len(input))
	for i, item := range input {
		ids[i] = item.VariantID
	}
	prices, err := queries.ListPrices(ctx, ids)
	if err != nil {
		return nil, err
	}
	left := map[int64]SoldItem{}
	for _, row := range prices {
		left[row.ID] = SoldItem{VariantID: row.ID, Product: row.Product, Variant: row.Variant, Price: row.Price}
	}
	for _, item := range before {
		left[item.VariantID] = item
	}

	var sold []SoldItem
	for i, one := range input {
		item, found := left[one.VariantID]
		delete(left, one.VariantID)
		field := fmt.Sprintf("items[%d].quantity", i)
		if !found { // or the list has it twice
			return nil, apierror.Invalid(field, "Menu ini tidak bisa diisi. Buka lagi halamannya, lalu ulangi.")
		}
		if one.Quantity == 0 {
			continue
		}
		if item.Price == 0 {
			return nil, apierror.Invalid(field, "Harganya belum diisi.")
		}
		item.Quantity = one.Quantity
		sold = append(sold, item)
	}
	return sold, nil
}

type itemChange struct {
	Name string `json:"name"`
	From int32  `json:"from"`
	To   int32  `json:"to"`
}

// compare returns the items of which another quantity was sold than before.
func compare(before, after []SoldItem) []itemChange {
	left := map[int64]int32{}
	for _, item := range after {
		left[item.VariantID] = item.Quantity
	}
	changes := []itemChange{}
	for _, item := range before {
		if quantity := left[item.VariantID]; quantity != item.Quantity {
			changes = append(changes, itemChange{Name: item.name(), From: item.Quantity, To: quantity})
		}
		delete(left, item.VariantID)
	}
	for _, item := range after {
		if quantity, isNew := left[item.VariantID]; isNew {
			changes = append(changes, itemChange{Name: item.name(), To: quantity})
		}
	}
	return changes
}

// cancel makes a day empty again, for example if it was filled in on the wrong
// date. What was there is only kept for the record.
func (s *Service) cancel(ctx context.Context, by auth.User, date string, input SalesCancellation) error {
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return apierror.Invalid("reason", "Wajib diisi.")
	}
	return s.change(ctx, by, date, input.Version, func(queries *dbgen.Queries, before DaySales) error {
		if before.Sale == nil {
			return errNotThere
		}
		err := queries.CancelSale(ctx, dbgen.CancelSaleParams{ID: before.Sale.ID, CancelledBy: by.ID, Reason: reason})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "sales.cancelled",
			SubjectID:  before.Sale.ID,
			Details: map[string]any{
				"date":     before.Date,
				"quantity": before.Sale.Quantity,
				"total":    before.Sale.Total,
				"reason":   reason,
			},
		})
	})
}

// change runs a transaction that gets the day as it was before. Nobody else can
// change that day until it is done.
func (s *Service) change(ctx context.Context, by auth.User, date string, version int32, run func(*dbgen.Queries, DaySales) error) error {
	if err := checkDay(by, date); err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockSalesDay(ctx, date); err != nil {
			return err
		}
		before, err := getDay(ctx, queries, date)
		if err != nil {
			return err
		}
		if before.Version != version {
			return errChanged
		}
		return run(queries, before)
	})
}
