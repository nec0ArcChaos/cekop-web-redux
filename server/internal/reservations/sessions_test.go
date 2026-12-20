package reservations

import (
	"reflect"
	"testing"
	"time"
)

// weekend has the two sessions on Friday and Saturday that the café starts with.
var weekend = ReservationSchedule{Weekdays: []int32{5, 6}, Times: []string{"19:00", "23:00"}, Hours: 3, Notice: 24, DaysAhead: 14}

func TestSessionsOn(t *testing.T) {
	friday := []ReservationSession{{Time: "19:00", End: "22:00"}, {Time: "23:00", End: "02:00"}}
	for date, want := range map[string][]ReservationSession{
		"2026-12-18": friday,
		"2026-12-19": friday, // Saturday has the same ones
		"2026-12-17": {},     // Thursday has none
		"2026-02-30": {},
	} {
		if got := sessionsOn(weekend, date); !reflect.DeepEqual(got, want) {
			t.Errorf("%s: got %v, want %v", date, got, want)
		}
	}
}

func TestNextSession(t *testing.T) {
	// days returns the two weeks from Thursday 17 December 2026, as they are
	// after the changes.
	days := func(changes ...func([]ReservationDay)) []ReservationDay {
		first := time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC)
		days := make([]ReservationDay, 14)
		for i := range days {
			date := first.AddDate(0, 0, i).Format(time.DateOnly)
			days[i] = ReservationDay{Date: date, Sessions: sessionsOn(weekend, date)}
		}
		for _, change := range changes {
			change(days)
		}
		return days
	}
	taken := func(date, clock string) func([]ReservationDay) {
		return func(days []ReservationDay) {
			for i := range days {
				for j := range days[i].Sessions {
					if days[i].Date == date && days[i].Sessions[j].Time == clock {
						days[i].Sessions[j].Taken = true
					}
				}
			}
		}
	}
	closed := func(date string) func([]ReservationDay) {
		return func(days []ReservationDay) {
			for i := range days {
				days[i].Closed = days[i].Closed || days[i].Date == date
			}
		}
	}
	everything := func(days []ReservationDay) {
		for i := range days {
			for j := range days[i].Sessions {
				days[i].Sessions[j].Taken = true
			}
		}
	}

	tests := map[string]struct {
		now    string
		notice time.Duration
		days   []ReservationDay
		want   string // empty if there is no session left
	}{
		"Friday evening":             {"2026-12-18T18:30:00+07:00", 24 * time.Hour, days(), "2026-12-19T19:00:00+07:00"},
		"the first one is taken":     {"2026-12-18T18:30:00+07:00", 24 * time.Hour, days(taken("2026-12-19", "19:00")), "2026-12-19T23:00:00+07:00"},
		"Saturday is full":           {"2026-12-18T18:30:00+07:00", 24 * time.Hour, days(taken("2026-12-19", "19:00"), taken("2026-12-19", "23:00")), "2026-12-25T19:00:00+07:00"},
		"Saturday is closed":         {"2026-12-18T18:30:00+07:00", 24 * time.Hour, days(closed("2026-12-19")), "2026-12-25T19:00:00+07:00"},
		"exactly a day before":       {"2026-12-18T19:00:00+07:00", 24 * time.Hour, days(), "2026-12-19T19:00:00+07:00"},
		"a minute too late":          {"2026-12-18T19:01:00+07:00", 24 * time.Hour, days(), "2026-12-19T23:00:00+07:00"},
		"Thursday night":             {"2026-12-17T22:30:00+07:00", 24 * time.Hour, days(), "2026-12-18T23:00:00+07:00"},
		"in another time zone":       {"2026-12-18T11:30:00Z", 24 * time.Hour, days(), "2026-12-19T19:00:00+07:00"},
		"without notice":             {"2026-12-18T18:30:00+07:00", 0, days(), "2026-12-18T19:00:00+07:00"},
		"a session that has started": {"2026-12-18T19:30:00+07:00", 0, days(), "2026-12-18T23:00:00+07:00"},
		"everything is taken":        {"2026-12-18T18:30:00+07:00", 24 * time.Hour, days(everything), ""},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			now, err := time.Parse(time.RFC3339, tt.now)
			if err != nil {
				t.Fatal(err)
			}
			got, ok := nextSession(tt.days, tt.notice, now)
			if tt.want == "" {
				if ok {
					t.Errorf("got %v, want none", got)
				}
				return
			}
			want, err := time.Parse(time.RFC3339, tt.want)
			if err != nil {
				t.Fatal(err)
			}
			if !ok || !got.Equal(want) {
				t.Errorf("got %v (%v), want %v", got, ok, want)
			}
		})
	}
}
