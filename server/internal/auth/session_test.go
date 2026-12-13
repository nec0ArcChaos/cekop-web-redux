package auth

import (
	"testing"
	"testing/synctest"
	"time"
)

func TestSessionEnd(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		now := time.Now()
		tests := map[string]struct {
			start time.Time
			want  time.Time
		}{
			"new session":            {now, now.Add(12 * time.Hour)},
			"used for three days":    {now.AddDate(0, 0, -3), now.Add(12 * time.Hour)},
			"an hour before the end": {now.AddDate(0, 0, -7).Add(time.Hour), now.Add(time.Hour)},
		}
		for name, tt := range tests {
			if got := sessionEnd(tt.start); !got.Equal(tt.want) {
				t.Errorf("%s: ends in %v, want %v", name, got.Sub(now), tt.want.Sub(now))
			}
		}
	})
}
