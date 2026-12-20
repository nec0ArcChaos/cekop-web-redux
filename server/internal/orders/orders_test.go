package orders

import (
	"testing"
	"time"

	"ceritakopi/server/internal/platform/wib"
)

// Sessions last until 02.00, so a new day starts at 04.00 in the café.
func TestDayOf(t *testing.T) {
	for clock, want := range map[string]string{
		"00:00": "2026-12-18",
		"02:30": "2026-12-18",
		"03:59": "2026-12-18",
		"04:00": "2026-12-19",
		"23:59": "2026-12-19",
	} {
		moment, err := wib.At("2026-12-19", clock)
		if err != nil {
			t.Fatal(err)
		}
		if got := dayOf(moment.In(time.UTC)); got != want {
			t.Errorf("an order at %s counts for %s, want %s", clock, got, want)
		}
	}
}

func TestPercentOf(t *testing.T) {
	tests := []struct {
		amount  int64
		percent int32
		want    int64
	}{
		{50000, 10, 5000},
		{12500, 15, 1900}, // 1875
		{20000, 1, 200},
		{100, 1, 100},
		{12350, 100, 12350},
		{50, 10, 50},
	}
	for _, tt := range tests {
		if got := percentOf(tt.amount, tt.percent); got != tt.want {
			t.Errorf("%d%% of %d = %d, want %d", tt.percent, tt.amount, got, tt.want)
		}
	}
}
