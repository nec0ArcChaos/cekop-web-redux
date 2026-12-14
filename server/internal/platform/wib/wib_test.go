package wib

import (
	"testing"
	"time"
)

// The day in the café starts while it is still the day before in UTC.
func TestDayStartsAtMidnightInTheCafe(t *testing.T) {
	midnight := time.Date(2026, 12, 18, 17, 0, 0, 0, time.UTC)
	for _, moment := range []time.Time{midnight, midnight.Add(24*time.Hour - time.Second)} {
		if got := Date(moment); got != "2026-12-19" {
			t.Errorf("date at %v = %s", moment, got)
		}
		if got := Midnight(moment); !got.Equal(midnight) {
			t.Errorf("midnight at %v = %v", moment, got)
		}
	}
	if got := Date(midnight.Add(-time.Second)); got != "2026-12-18" {
		t.Errorf("date just before midnight = %s", got)
	}
}

func TestAt(t *testing.T) {
	got, err := At("2026-12-19", "13:00")
	if err != nil {
		t.Fatal(err)
	}
	if want := time.Date(2026, 12, 19, 6, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("got %v, want %v", got, want)
	}
	if Date(got) != "2026-12-19" || Clock(got) != "13:00" {
		t.Errorf("reads back as %s %s", Date(got), Clock(got))
	}
	for _, wrong := range [][2]string{{"2026-02-30", "13:00"}, {"2026-12-19", ""}, {"", "13:00"}} {
		if _, err := At(wrong[0], wrong[1]); err == nil {
			t.Errorf("%q is accepted", wrong)
		}
	}
}
