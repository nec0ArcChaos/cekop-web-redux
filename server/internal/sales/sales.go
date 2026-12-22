// Package sales adds up what the café sells each day, from the files that the
// POS exports.
package sales

import (
	"context"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/dbgen"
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
	Recorded bool   `json:"recorded" doc:"Whether its sales were imported"`
	Closed   bool   `json:"closed" doc:"Whether the café was closed, so there is nothing to import"`
	Manual   bool   `json:"manual" doc:"Whether the file was filled in by hand instead of coming from the POS"`
	Quantity int64  `json:"quantity"`
	Total    int64  `json:"total" doc:"What customers paid, in rupiah"`
	Discount int64  `json:"discount" doc:"How much less that is than the items cost. 0 while it is not known"`
	Cash     int64  `json:"cash" doc:"The part of the total that was paid in cash. 0 while it is not known"`
	QRIS     int64  `json:"qris" doc:"The part of the total that was paid with QRIS. 0 while it is not known"`
}

// DaySales is everything that was imported for a day.
type DaySales struct {
	Date      string `json:"date" format:"date"`
	Version   int32  `json:"version" doc:"Goes up with every change to this day. Send it along to make the next one"`
	Sale      *Sale  `json:"sale,omitempty" doc:"What counts. Missing if nothing was imported"`
	Cancelled []Sale `json:"cancelled" doc:"What was imported before, but does not count any more"`
}

// Sale is the sales file of a day, as it was imported.
type Sale struct {
	ID    int64      `json:"id"`
	Items []SoldItem `json:"items" doc:"The most popular first"`
	// Without a key it was filled in by hand.
	Key             *KeyName      `json:"key,omitempty" doc:"The cashier key that signed the file. Missing if it was filled in by hand"`
	Orders          int32         `json:"orders" doc:"Paid orders, without the cancelled ones. 0 if a file filled in by hand does not say"`
	Quantity        int64         `json:"quantity"`
	Total           int64         `json:"total" doc:"What customers paid, in rupiah, after discounts"`
	Discount        int64         `json:"discount"`
	Cash            int64         `json:"cash"`
	QRIS            int64         `json:"qris"`
	CancelledOrders int32         `json:"cancelledOrders"`
	CancelledTotal  int64         `json:"cancelledTotal" doc:"Of the cancelled orders, which is not part of the total"`
	Opening         *int64        `json:"opening,omitempty" doc:"Cash in the drawer before the first sale. Missing if it was not counted"`
	Closing         *int64        `json:"closing,omitempty" doc:"Cash in the drawer when the café closed. Missing if it was not counted"`
	SavedBy         string        `json:"savedBy" doc:"Name of the employee who imported it"`
	SavedAt         time.Time     `json:"savedAt"`
	Cancellation    *Cancellation `json:"cancellation,omitempty"`
}

// KeyName tells which cashier key signed a file.
type KeyName struct {
	Code string `json:"code" doc:"Such as 1A2B-3C4D-5E6F-7A8B"`
	Name string `json:"name"`
}

type Cancellation struct {
	By     string    `json:"by" doc:"Name of the employee who cancelled it"`
	At     time.Time `json:"at"`
	Reason string    `json:"reason"`
}

type SoldItem struct {
	Code      string `json:"code" doc:"Such as M-0012"`
	Name      string `json:"name" doc:"As the file had it"`
	VariantID int64  `json:"variantId,omitempty" doc:"Missing if the menu has no item with that code"`
	Quantity  int32  `json:"quantity"`
	Price     int64  `json:"price" doc:"What one cost at that moment, in rupiah"`
}

// checkDay reports whether the user can open a day. Without the permission for
// reports that is only today and yesterday, because a day that ends after
// midnight still belongs to the day before.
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
			Manual:   row.Manual,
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

	found := DaySales{Date: date, Cancelled: []Sale{}}
	for _, row := range rows {
		sale := saleOf(row)
		for _, item := range items {
			if item.SaleID != sale.ID {
				continue
			}
			one := SoldItem{Code: item.Code, Name: item.Name, Quantity: item.Quantity, Price: item.Price}
			if item.VariantID != nil {
				one.VariantID = *item.VariantID
			}
			sale.Items = append(sale.Items, one)
		}
		var subtotal int64
		sale.Quantity, subtotal = sum(sale.Items)
		sale.Total = subtotal - sale.Discount

		found.Version = max(found.Version, row.Sale.Version)
		if row.Sale.CancelledAt == nil {
			found.Sale = &sale
			continue
		}
		sale.Cancellation = &Cancellation{
			By:     *row.CancelledBy,
			At:     *row.Sale.CancelledAt,
			Reason: *row.Sale.CancelReason,
		}
		found.Cancelled = append(found.Cancelled, sale)
	}
	return found, nil
}

func saleOf(row dbgen.FindSalesRow) Sale {
	sale := Sale{
		ID:              row.Sale.ID,
		Items:           []SoldItem{},
		Orders:          row.Sale.Orders,
		Discount:        row.Sale.Discount,
		Cash:            row.Sale.Cash,
		QRIS:            row.Sale.Qris,
		CancelledOrders: row.Sale.CancelledOrders,
		CancelledTotal:  row.Sale.CancelledTotal,
		Opening:         row.Sale.OpeningCash,
		Closing:         row.Sale.ClosingCash,
		SavedBy:         row.SavedBy,
		SavedAt:         row.Sale.SavedAt,
	}
	if row.KeyCode != nil {
		sale.Key = &KeyName{Code: *row.KeyCode, Name: *row.KeyName}
	}
	return sale
}

func sum(items []SoldItem) (quantity, total int64) {
	for _, item := range items {
		quantity += int64(item.Quantity)
		total += int64(item.Quantity) * item.Price
	}
	return quantity, total
}
