package orders

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// add saves an order. The customer has already paid by then, so what has
// changed on the menu in the meantime is no reason to refuse it. An order that
// is there already stays as it is.
func (s *Service) add(ctx context.Context, by auth.User, uuid string, input OrderInput) error {
	if err := input.check(); err != nil {
		return err
	}
	if err := s.checkMaker(ctx, input); err != nil {
		return err
	}
	// The clock of a tablet can be ahead.
	madeAt := input.MadeAt
	if now := time.Now(); madeAt.After(now) {
		madeAt = now
	}
	day, err := wib.At(dayOf(madeAt), "00:00")
	if err != nil {
		return err
	}

	order := dbgen.AddOrderParams{
		Uuid:         uuid,
		Day:          day,
		Number:       input.Number,
		MadeBy:       input.MadeBy,
		SentBy:       by.ID,
		MadeAt:       madeAt,
		CustomerName: strings.TrimSpace(input.CustomerName),
		Service:      input.Service,
		Discount:     input.Discount,
		Total:        input.Total,
		Payment:      input.Payment,
	}
	if input.DiscountPercent > 0 {
		order.DiscountPercent = &input.DiscountPercent
	}
	if input.Payment == "cash" {
		order.CashReceived = &input.CashReceived
	}

	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.AddOrder(ctx, order)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil // sent before
		}
		if err != nil {
			return err
		}
		if err := addItems(ctx, queries, id, input.Items); err != nil {
			return err
		}
		if input.Discount == 0 {
			return nil
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: input.MadeBy,
			Action:     "order.discounted",
			SubjectID:  id,
			Details:    map[string]any{"discount": input.Discount, "total": input.Total},
		})
	})
}

func (s *Service) checkMaker(ctx context.Context, input OrderInput) error {
	rights, err := s.queries.GetRights(ctx, input.MadeBy)
	if errors.Is(err, pgx.ErrNoRows) {
		return apierror.Invalid("madeBy", "Karyawan ini tidak dikenal.")
	}
	if err != nil {
		return err
	}
	granted := auth.Granted(rights.IsOwner, rights.Permissions)
	if input.Discount > 0 && !slices.Contains(granted, auth.GiveDiscounts) {
		return errMayNotGiveDiscount
	}
	return nil
}

func addItems(ctx context.Context, queries *dbgen.Queries, id int64, items []OrderItemInput) error {
	variants := make([]int64, len(items))
	for i, item := range items {
		variants[i] = item.VariantID
	}
	found, err := queries.ListPrices(ctx, variants)
	if err != nil {
		return err
	}
	prices := map[int64]int64{}
	for _, variant := range found {
		prices[variant.ID] = variant.Price
	}

	rows := make([]dbgen.AddOrderItemsParams, len(items))
	for i, item := range items {
		price, known := prices[item.VariantID]
		delete(prices, item.VariantID)
		if !known { // or the order has it twice
			return apierror.Invalid(fmt.Sprintf("items[%d].variantId", i), "Menu ini tidak dikenal.")
		}
		rows[i] = dbgen.AddOrderItemsParams{
			OrderID:   id,
			VariantID: item.VariantID,
			Quantity:  item.Quantity,
			Price:     item.Price,
			MenuPrice: price,
		}
	}
	_, err = queries.AddOrderItems(ctx, rows)
	return err
}

// check makes sure that the POS has calculated right.
func (in OrderInput) check() error {
	var subtotal int64
	for _, item := range in.Items {
		subtotal += int64(item.Quantity) * item.Price
	}
	if in.DiscountPercent > 0 && in.Discount != percentOf(subtotal, in.DiscountPercent) {
		return apierror.Invalid("discount", "Diskonnya tidak cocok dengan persennya.")
	}
	if in.Discount > subtotal {
		return apierror.Invalid("discount", "Diskonnya lebih besar dari harga pesanannya.")
	}
	if in.Total != subtotal-in.Discount {
		return apierror.Invalid("total", "Totalnya tidak cocok dengan isi pesanannya.")
	}
	if in.Payment == "cash" && in.CashReceived < in.Total {
		return apierror.Invalid("cashReceived", "Uangnya kurang dari totalnya.")
	}
	return nil
}

// percentOf is rounded up to a whole Rp 100, the smallest amount that people
// can still pay in cash.
func percentOf(amount int64, percent int32) int64 {
	const whole = 100 * 100
	return min(amount, (amount*int64(percent)+whole-1)/whole*100)
}
