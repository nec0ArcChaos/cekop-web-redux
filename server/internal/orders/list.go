package orders

import (
	"context"
	"time"

	"ceritakopi/server/internal/dbgen"
)

// Order is what a customer ordered and paid.
type Order struct {
	ID              string        `json:"id" format:"uuid"`
	Number          int32         `json:"number" doc:"Starts at 1 every day"`
	MadeBy          string        `json:"madeBy" doc:"Name of the employee"`
	MadeAt          time.Time     `json:"madeAt"`
	CustomerName    string        `json:"customerName" doc:"Empty if nobody asked, and after 30 days"`
	Service         string        `json:"service" enum:"dine_in,takeaway"`
	Items           []OrderItem   `json:"items"`
	Discount        int64         `json:"discount" doc:"In rupiah"`
	DiscountPercent int32         `json:"discountPercent,omitempty" doc:"Only if the discount was a percentage"`
	Total           int64         `json:"total" doc:"What the customer paid, in rupiah"`
	Payment         string        `json:"payment" enum:"cash,qris"`
	CashReceived    int64         `json:"cashReceived,omitempty" doc:"What the customer handed over. Only for cash"`
	Cancellation    *Cancellation `json:"cancellation,omitempty" doc:"Missing if the order counts"`
}

type Cancellation struct {
	By     string    `json:"by" doc:"Name of the employee who cancelled it"`
	At     time.Time `json:"at"`
	Reason string    `json:"reason"`
}

type OrderItem struct {
	VariantID int64  `json:"variantId"`
	Product   string `json:"product"`
	Variant   string `json:"variant" doc:"Empty if the product has only one"`
	Quantity  int32  `json:"quantity"`
	Price     int64  `json:"price" doc:"What the customer paid for one, in rupiah"`
}

// List returns the orders of a day, the latest first, also the cancelled ones.
func List(ctx context.Context, queries *dbgen.Queries, day time.Time) ([]Order, error) {
	rows, err := queries.ListOrders(ctx, day)
	if err != nil {
		return nil, err
	}
	items, err := queries.ListOrderItems(ctx, day)
	if err != nil {
		return nil, err
	}
	itemsOf := map[int64][]OrderItem{}
	for _, row := range items {
		id := row.OrderItem.OrderID
		itemsOf[id] = append(itemsOf[id], OrderItem{
			VariantID: row.OrderItem.VariantID,
			Product:   row.Product,
			Variant:   row.Variant,
			Quantity:  row.OrderItem.Quantity,
			Price:     row.OrderItem.Price,
		})
	}

	orders := make([]Order, len(rows))
	for i, row := range rows {
		orders[i] = Order{
			ID:           row.Order.Uuid,
			Number:       row.Order.Number,
			MadeBy:       row.MadeBy,
			MadeAt:       row.Order.MadeAt,
			CustomerName: row.Order.CustomerName,
			Service:      row.Order.Service,
			Items:        itemsOf[row.Order.ID],
			Discount:     row.Order.Discount,
			Total:        row.Order.Total,
			Payment:      row.Order.Payment,
		}
		if percent := row.Order.DiscountPercent; percent != nil {
			orders[i].DiscountPercent = *percent
		}
		if received := row.Order.CashReceived; received != nil {
			orders[i].CashReceived = *received
		}
		if row.Order.CancelledAt != nil {
			orders[i].Cancellation = &Cancellation{
				By:     *row.CancelledBy,
				At:     *row.Order.CancelledAt,
				Reason: *row.Order.CancelReason,
			}
		}
	}
	return orders, nil
}
