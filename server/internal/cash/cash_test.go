package cash_test

import (
	"fmt"
	"net/http"
	"slices"
	"testing"
	"time"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/cash"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/sales"
)

const first, second = "0193e1a0-0000-7000-8000-000000000001", "0193e1a0-0000-7000-8000-000000000002"

func count(by apitest.Device, id string, input cash.CountInput) apitest.Response {
	return by.Send(http.MethodPut, "/cash-counts/"+id, input)
}

func today(t *testing.T, by apitest.Device) []string {
	t.Helper()
	return describe(apitest.Read[[]cash.Count](t, by.Send(http.MethodGet, "/cash-counts", nil)))
}

func describe(counts []cash.Count) []string {
	var described []string
	for _, count := range counts {
		described = append(described, fmt.Sprintf("%s %d by %s %q", count.Kind, count.Amount, count.By, count.Note))
	}
	return described
}

func TestCount(t *testing.T) {
	t.Parallel()
	app := apitest.Start(t)
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Penjaga', '{orders}'), ('Gudang', '{products}')")
	sari, bayu := app.AddEmployee("Sari", "Penjaga"), app.AddEmployee("Bayu", "Penjaga")
	cici := app.AddEmployee("Cici", "Gudang")

	if got := today(t, sari); len(got) != 0 {
		t.Errorf("counts %q before anyone counted", got)
	}
	now := time.Now()
	opening := cash.CountInput{Kind: "opening", Amount: 200000, By: sari.UserID(), At: now.Add(-time.Second)}
	closing := cash.CountInput{Kind: "closing", Amount: 350000, Note: " Beli es batu ", By: sari.UserID(), At: now}

	// Bayu sends what Sari counted, and the later one can arrive first.
	apitest.Expect(t, count(bayu, second, closing), http.StatusNoContent, "")
	for _, answer := range app.AtOnce("cash_counts", func() apitest.Response { return count(bayu, first, opening) }) {
		apitest.Expect(t, answer, http.StatusNoContent, "")
	}
	// The POS sends it again if it got no answer.
	opening.Amount = 1
	apitest.Expect(t, count(sari, first, opening), http.StatusNoContent, "")

	want := []string{`opening 200000 by Sari ""`, `closing 350000 by Sari "Beli es batu"`}
	if got := today(t, sari); !slices.Equal(got, want) {
		t.Errorf("today %q, want %q", got, want)
	}

	dika := app.LoggedIn(apitest.Username, apitest.Password)
	day := apitest.Read[sales.DaySales](t, dika.Send(http.MethodGet, "/sales/"+orders.DayOf(now), nil))
	if got := describe(day.CashCounts); !slices.Equal(got, want) {
		t.Errorf("in the back office %q, want %q", got, want)
	}

	// What waited on the tablet counts for the day it was counted.
	app.Exec("DELETE FROM cash_counts")
	opening.At = now.AddDate(0, 0, -1)
	apitest.Expect(t, count(sari, first, opening), http.StatusNoContent, "")
	if got := today(t, sari); len(got) != 0 {
		t.Errorf("today %q, want nothing from yesterday", got)
	}

	// A clock that is ahead does not move it to another day.
	closing.At = now.AddDate(0, 0, 2)
	apitest.Expect(t, count(sari, second, closing), http.StatusNoContent, "")
	if got := today(t, sari); len(got) != 1 {
		t.Errorf("today %q, want one count", got)
	}

	for _, tt := range []struct {
		change  func(*cash.CountInput)
		status  int
		message string
	}{
		{func(in *cash.CountInput) { in.By = 999 }, http.StatusUnprocessableEntity, "tidak dikenal"},
		{func(in *cash.CountInput) { in.By = cici.UserID() }, http.StatusForbidden, "tidak punya akses"},
		{func(in *cash.CountInput) { in.Amount = -1 }, http.StatusUnprocessableEntity, ""},
		{func(in *cash.CountInput) { in.Kind = "lunch" }, http.StatusUnprocessableEntity, ""},
	} {
		input := closing
		tt.change(&input)
		apitest.Expect(t, count(sari, first, input), tt.status, tt.message)
	}
	apitest.Expect(t, count(cici, first, closing), http.StatusForbidden, "tidak punya akses")
	apitest.Expect(t, cici.Send(http.MethodGet, "/cash-counts", nil), http.StatusForbidden, "tidak punya akses")
}
