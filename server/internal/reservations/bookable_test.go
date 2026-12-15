package reservations

import (
	"reflect"
	"testing"
	"time"
)

func TestBookableDays(t *testing.T) {
	times := []string{"10:00", "13:00"}
	at := func(moment string) time.Time {
		t.Helper()
		parsed, err := time.Parse(time.RFC3339, moment)
		if err != nil {
			t.Fatal(err)
		}
		return parsed
	}

	tests := map[string]struct {
		now   string
		count int
		want  []bookableDay
	}{
		"in the morning": {"2026-12-19T09:00:00+07:00", 3, []bookableDay{
			{"2026-12-19", times}, {"2026-12-20", times}, {"2026-12-21", times},
		}},
		"after the first time": {"2026-12-19T10:00:00+07:00", 2, []bookableDay{
			{"2026-12-19", []string{"13:00"}}, {"2026-12-20", times},
		}},
		"after the last time": {"2026-12-19T13:00:00+07:00", 2, []bookableDay{
			{"2026-12-20", times}, {"2026-12-21", times},
		}},
		"at the end of the year": {"2026-12-31T20:00:00+07:00", 1, []bookableDay{
			{"2027-01-01", times},
		}},
		"in another time zone": {"2026-12-19T05:30:00Z", 1, []bookableDay{
			{"2026-12-19", []string{"13:00"}},
		}},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			if got := bookableDays(times, tt.count, at(tt.now)); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}
