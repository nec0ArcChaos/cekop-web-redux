// Package orders records what customers order and pay at the POS.
package orders

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// dayStarts is how long after midnight a new day begins. Sessions last until
// 02.00, and what is sold by then still belongs to the evening.
const dayStarts = 4 * time.Hour

// Customers give their name so that staff can call it. It is erased this many
// days later.
const daysNamed = 30

var errMayNotGiveDiscount = apierror.New(http.StatusForbidden, "Yang membuat pesanan ini tidak punya akses untuk memberi diskon.")

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

// OrderInput is an order that has been paid.
type OrderInput struct {
	Number          int32            `json:"number" minimum:"1" maximum:"99999" doc:"Starts at 1 every day"`
	MadeBy          int64            `json:"madeBy" doc:"ID of the employee. Someone else can send the order later"`
	MadeAt          time.Time        `json:"madeAt"`
	CustomerName    string           `json:"customerName" maxLength:"50" doc:"Empty if nobody asked"`
	Service         string           `json:"service" enum:"dine_in,takeaway"`
	Items           []OrderItemInput `json:"items" minItems:"1" maxItems:"200"`
	Discount        int64            `json:"discount" minimum:"0" maximum:"1000000000" doc:"Off the whole order, in rupiah"`
	DiscountPercent int32            `json:"discountPercent,omitempty" minimum:"1" maximum:"100" doc:"Only if the discount is a percentage. It is rounded up to a whole Rp 100"`
	Total           int64            `json:"total" minimum:"0" doc:"What the customer paid, in rupiah"`
	Payment         string           `json:"payment" enum:"cash,qris"`
	CashReceived    int64            `json:"cashReceived,omitempty" minimum:"0" maximum:"1000000000" doc:"What the customer handed over. Only for cash"`
}

type OrderItemInput struct {
	VariantID int64 `json:"variantId"`
	Quantity  int32 `json:"quantity" minimum:"1" maximum:"999"`
	Price     int64 `json:"price" minimum:"100" maximum:"10000000" doc:"What the customer paid for one, in rupiah"`
}

// Today is what the POS needs to give orders a number and a time by itself.
type Today struct {
	Now        time.Time `json:"now" doc:"The clock of a tablet can be wrong"`
	Day        string    `json:"day" format:"date" doc:"A new one starts at 04.00"`
	LastNumber int32     `json:"lastNumber" doc:"0 if there is no order yet"`
}

// dayOf returns the date that an order of that moment counts for.
func dayOf(moment time.Time) string { return wib.Date(moment.Add(-dayStarts)) }

func (s *Service) today(ctx context.Context) (Today, error) {
	now := time.Now()
	day, err := wib.At(dayOf(now), "00:00")
	if err != nil {
		return Today{}, err
	}
	number, err := s.queries.GetLastOrderNumber(ctx, day)
	return Today{Now: now, Day: dayOf(now), LastNumber: number}, err
}

func (s *Service) listToday(ctx context.Context) ([]Order, error) {
	day, err := wib.At(dayOf(time.Now()), "00:00")
	if err != nil {
		return nil, err
	}
	return List(ctx, s.queries, day)
}

// Erase removes the names of customers from old orders.
func (s *Service) Erase(ctx context.Context) error {
	erased, err := s.queries.EraseCustomerNames(ctx, wib.Midnight(time.Now()).AddDate(0, 0, -daysNamed))
	if erased > 0 {
		slog.Info("old customer names erased", "orders", erased)
	}
	return err
}
