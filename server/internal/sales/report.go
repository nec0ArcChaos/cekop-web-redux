package sales

import (
	"context"
	"errors"
	"net/http"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// maxReportDays is a year, also when it has a leap day.
const maxReportDays = 366

var errTooLongReport = apierror.New(http.StatusUnprocessableEntity, "Pilih paling lama setahun.")

// Report is what was sold in a period, for the graphs and the download.
type Report struct {
	FirstDay string      `json:"firstDay,omitempty" format:"date" doc:"The first day of which anything is known. Missing until something is sold"`
	Days     []DayTotal  `json:"days" doc:"Every day of the period"`
	Items    []ItemTotal `json:"items" doc:"What was sold, the most first. What nobody bought is not in it"`
}

// ItemTotal is how many of a menu item were sold.
type ItemTotal struct {
	Code      string `json:"code"`
	VariantID int64  `json:"variantId,omitempty" doc:"Missing if the menu has no item with that code"`
	Category  string `json:"category" doc:"Empty if the menu has no item with that code"`
	Name      string `json:"name" doc:"As on the menu now, such as Latte, Panas. Otherwise as in the file"`
	Quantity  int64  `json:"quantity"`
	Total     int64  `json:"total" doc:"In rupiah, at the prices of the days it was sold and without discounts"`
}

func (s *Service) report(ctx context.Context, user auth.User, from, to string) (Report, error) {
	if err := checkDay(user, to); err != nil {
		return Report{}, err
	}
	first, err := wib.At(from, "00:00")
	if err != nil {
		return Report{}, err
	}
	last, err := wib.At(to, "00:00")
	if err != nil {
		return Report{}, err
	}
	if last.After(first.AddDate(0, 0, maxReportDays-1)) {
		return Report{}, errTooLongReport
	}

	days, err := s.listDays(ctx, first, last)
	if err != nil {
		return Report{}, err
	}
	rows, err := s.queries.ListItemTotals(ctx, dbgen.ListItemTotalsParams{FromDay: first, UntilDay: last})
	if err != nil {
		return Report{}, err
	}
	report := Report{Days: days, Items: make([]ItemTotal, len(rows))}
	for i, row := range rows {
		report.Items[i] = ItemTotal{
			Code:     row.Code,
			Category: row.Category,
			Name:     row.Name,
			Quantity: row.Quantity,
			Total:    row.Total,
		}
		if row.VariantID != nil {
			report.Items[i].VariantID = *row.VariantID
		}
	}

	firstDay, err := s.queries.FindFirstSalesDay(ctx)
	switch {
	case err == nil:
		report.FirstDay = wib.Date(firstDay)
	case !errors.Is(err, pgx.ErrNoRows):
		return Report{}, err
	}
	return report, nil
}
