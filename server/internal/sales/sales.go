// Package sales adds up what the café sells each day. It comes from the orders
// of the POS. On a day without any, staff can count it by hand.
package sales

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/cash"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// maxDays keeps a list from asking for years at once.
const maxDays = 62

var (
	errNotYet      = apierror.New(http.StatusUnprocessableEntity, "Tanggal ini belum tiba.")
	errTooLongAgo  = apierror.New(http.StatusForbidden, "Kamu cuma bisa membuka penjualan hari ini dan kemarin.")
	errTooManyDays = apierror.New(http.StatusUnprocessableEntity, "Pilih paling banyak dua bulan.")
)

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

// DayTotal is how much was sold on a day.
type DayTotal struct {
	Date     string `json:"date" format:"date"`
	Recorded bool   `json:"recorded" doc:"Whether the POS had orders, or someone filled in what was sold"`
	Closed   bool   `json:"closed" doc:"Whether the café was closed, so nobody has to fill in anything"`
	Quantity int64  `json:"quantity"`
	Total    int64  `json:"total" doc:"What customers paid, in rupiah"`
	Discount int64  `json:"discount" doc:"How much less that is than the items cost. Only the POS knows it"`
	Cash     int64  `json:"cash" doc:"The part of the total that was paid in cash. Only the POS knows it"`
	QRIS     int64  `json:"qris" doc:"The part of the total that was paid with QRIS. Only the POS knows it"`
}

// DaySales is everything that was recorded for a day. If the POS had orders that
// were not cancelled, only those count.
type DaySales struct {
	Date       string         `json:"date" format:"date"`
	POS        *POSSales      `json:"pos,omitempty" doc:"What the POS sold. Missing if it had no orders that count"`
	Orders     []orders.Order `json:"orders" doc:"All orders of the POS, the latest first"`
	CashCounts []cash.Count   `json:"cashCounts" doc:"What staff counted in the drawer, the latest last"`
	Version    int32          `json:"version" doc:"Goes up with every change by hand to this day. Send it along to make the next one"`
	Sale       *Sale          `json:"sale,omitempty" doc:"What was filled in by hand. It only counts if pos is missing"`
	Cancelled  []Sale         `json:"cancelled" doc:"What was filled in before, but does not count any more"`
}

// Sale is what someone recorded as sold.
type Sale struct {
	ID           int64                `json:"id"`
	Items        []SoldItem           `json:"items" doc:"The most popular first"`
	Quantity     int64                `json:"quantity"`
	Total        int64                `json:"total" doc:"In rupiah"`
	SavedBy      string               `json:"savedBy" doc:"Name of the employee who saved it last"`
	SavedAt      time.Time            `json:"savedAt"`
	Cancellation *orders.Cancellation `json:"cancellation,omitempty"`
}

type SoldItem struct {
	VariantID int64  `json:"variantId"`
	Product   string `json:"product"`
	Variant   string `json:"variant" doc:"Empty if the product has only one"`
	Quantity  int32  `json:"quantity"`
	Price     int64  `json:"price" doc:"What one cost at that moment, in rupiah"`
}

// name is how people tell it apart on a list, such as "Latte, Panas".
func (i SoldItem) name() string {
	if i.Variant == "" {
		return i.Product
	}
	return i.Product + ", " + i.Variant
}

// checkDay reports whether the user can open a day. Without the permission for
// reports that is only today and yesterday, because a count that is not finished
// at midnight still belongs to the day before.
func checkDay(user auth.User, date string) error {
	now := time.Now()
	if date > wib.Date(now) {
		return errNotYet
	}
	if date < wib.Date(now.AddDate(0, 0, -1)) && !user.May(auth.SeeSalesReports) {
		return errTooLongAgo
	}
	return nil
}

// days returns every day from one date to another.
func (s *Service) days(ctx context.Context, user auth.User, from, to string) ([]DayTotal, error) {
	if err := checkDay(user, from); err != nil {
		return nil, err
	}
	first, err := wib.At(from, "00:00")
	if err != nil {
		return nil, err
	}
	last, err := wib.At(to, "00:00")
	if err != nil {
		return nil, err
	}
	if last.After(first.AddDate(0, 0, maxDays-1)) {
		return nil, errTooManyDays
	}
	return s.listDays(ctx, first, last)
}

func (s *Service) listDays(ctx context.Context, first, last time.Time) ([]DayTotal, error) {
	rows, err := s.queries.ListDayTotals(ctx, dbgen.ListDayTotalsParams{FromDay: first, UntilDay: last})
	if err != nil {
		return nil, err
	}
	days := make([]DayTotal, len(rows))
	for i, row := range rows {
		days[i] = DayTotal{
			Date:     wib.Date(row.Day),
			Recorded: row.Recorded,
			Closed:   row.Closed,
			Quantity: row.Quantity,
			Total:    row.Total,
			Discount: row.Discount,
			Cash:     row.Cash,
			QRIS:     row.Qris,
		}
	}
	return days, nil
}

func (s *Service) day(ctx context.Context, user auth.User, date string) (DaySales, error) {
	if err := checkDay(user, date); err != nil {
		return DaySales{}, err
	}
	return getDay(ctx, s.queries, date)
}

func getDay(ctx context.Context, queries *dbgen.Queries, date string) (DaySales, error) {
	day, err := wib.At(date, "00:00")
	if err != nil {
		return DaySales{}, err
	}
	rows, err := queries.FindSales(ctx, day)
	if err != nil {
		return DaySales{}, err
	}
	items, err := queries.ListSaleItems(ctx, day)
	if err != nil {
		return DaySales{}, err
	}

	fromPOS, err := orders.List(ctx, queries, day)
	if err != nil {
		return DaySales{}, err
	}

	counts, err := cash.List(ctx, queries, day)
	if err != nil {
		return DaySales{}, err
	}

	found := DaySales{Date: date, POS: addUp(fromPOS), Orders: fromPOS, CashCounts: counts, Cancelled: []Sale{}}
	for _, row := range rows {
		sale := Sale{ID: row.Sale.ID, Items: []SoldItem{}, SavedBy: row.SavedBy, SavedAt: row.Sale.SavedAt}
		for _, item := range items {
			if item.SaleItem.SaleID == sale.ID {
				sale.Items = append(sale.Items, SoldItem{
					VariantID: item.SaleItem.VariantID,
					Product:   item.Product,
					Variant:   item.Variant,
					Quantity:  item.SaleItem.Quantity,
					Price:     item.SaleItem.Price,
				})
			}
		}
		sale.Quantity, sale.Total = sum(sale.Items)

		found.Version = max(found.Version, row.Sale.Version)
		if row.Sale.CancelledAt == nil {
			found.Sale = &sale
			continue
		}
		sale.Cancellation = &orders.Cancellation{
			By:     *row.CancelledBy,
			At:     *row.Sale.CancelledAt,
			Reason: *row.Sale.CancelReason,
		}
		found.Cancelled = append(found.Cancelled, sale)
	}
	return found, nil
}

func sum(items []SoldItem) (quantity, total int64) {
	for _, item := range items {
		quantity += int64(item.Quantity)
		total += int64(item.Quantity) * item.Price
	}
	return quantity, total
}
