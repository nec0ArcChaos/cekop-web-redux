package sales

import (
	"cmp"
	"context"
	"net/http"
	"slices"
	"time"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/platform/apierror"
)

var errFromPOS = apierror.New(http.StatusConflict, "Penjualan di tanggal ini sudah masuk dari kasir, jadi tidak perlu diisi lagi.")

// POSSales is what the POS recorded for a day.
type POSSales struct {
	Items    []SoldItem     `json:"items" doc:"The most popular first. Something that had two prices is in it twice"`
	Quantity int64          `json:"quantity"`
	Total    int64          `json:"total" doc:"What customers paid, in rupiah"`
	Discount int64          `json:"discount" doc:"How much less that is than the items cost"`
	Cash     int64          `json:"cash" doc:"The part of the total that was paid in cash"`
	QRIS     int64          `json:"qris" doc:"The part of the total that was paid with QRIS"`
	Orders   []orders.Order `json:"orders" doc:"The latest first"`
}

// posSales returns nil if there was no order that day.
func posSales(ctx context.Context, queries *dbgen.Queries, day time.Time) (*POSSales, error) {
	list, err := orders.List(ctx, queries, day)
	if err != nil || len(list) == 0 {
		return nil, err
	}
	sold := &POSSales{Orders: list}
	type priced struct{ variantID, price int64 }
	places := map[priced]int{}
	for _, order := range list {
		sold.Total += order.Total
		sold.Discount += order.Discount
		if order.Payment == "cash" {
			sold.Cash += order.Total
		} else {
			sold.QRIS += order.Total
		}
		for _, item := range order.Items {
			sold.Quantity += int64(item.Quantity)
			key := priced{item.VariantID, item.Price}
			if place, found := places[key]; found {
				sold.Items[place].Quantity += item.Quantity
				continue
			}
			places[key] = len(sold.Items)
			sold.Items = append(sold.Items, SoldItem(item))
		}
	}
	slices.SortFunc(sold.Items, func(a, b SoldItem) int {
		return cmp.Or(
			cmp.Compare(b.Quantity, a.Quantity),
			cmp.Compare(a.name(), b.name()),
			cmp.Compare(a.Price, b.Price),
		)
	})
	return sold, nil
}
