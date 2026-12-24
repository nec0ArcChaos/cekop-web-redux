package stock

import (
	"net/http"
	"time"

	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// firstDate is long before the café opened. An earlier date is a typo.
const firstDate = "2020-01-01"

// maxDays keeps a list from asking for years at once.
const maxDays = 366

var errTooManyDays = apierror.New(http.StatusUnprocessableEntity, "Pilih paling lama satu tahun.")

// checkDate returns the date if something can have happened on it.
func checkDate(field, date string) (time.Time, error) {
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		return day, apierror.Invalid(field, "Isi tanggal seperti 2026-12-20.")
	}
	if date > wib.Date(time.Now()) {
		return day, apierror.Invalid(field, "Tanggal ini belum tiba.")
	}
	if date < firstDate {
		return day, apierror.Invalid(field, "Cek lagi tahunnya.")
	}
	return day, nil
}

// checkPeriod returns the first and the last day of a list.
func checkPeriod(from, to string) (time.Time, time.Time, error) {
	first, err := time.Parse(time.DateOnly, from)
	if err != nil {
		return first, first, apierror.Invalid("from", "Bukan tanggal.")
	}
	last, err := time.Parse(time.DateOnly, to)
	if err != nil {
		return first, last, apierror.Invalid("to", "Bukan tanggal.")
	}
	if last.Before(first) || last.After(first.AddDate(0, 0, maxDays-1)) {
		return first, last, errTooManyDays
	}
	return first, last, nil
}
