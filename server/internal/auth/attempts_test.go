package auth

import (
	"testing"
	"testing/synctest"
	"time"
)

func TestAttemptsWaitLongerEachTime(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var tries attempts
		for i := range freeAttempts {
			if wait := tries.start("dika"); wait != 0 {
				t.Fatalf("attempt %d has to wait %v", i+1, wait)
			}
		}

		for _, want := range []time.Duration{30 * time.Second, time.Minute, 2 * time.Minute, 4 * time.Minute, 8 * time.Minute, 16 * time.Minute, 16 * time.Minute} {
			if got := tries.start("dika"); got != want {
				t.Fatalf("wait = %v, want %v", got, want)
			}
			time.Sleep(want)
			if got := tries.start("dika"); got != 0 {
				t.Fatalf("still has to wait %v afterwards", got)
			}
		}
	})
}

func TestAttemptsAreCountedPerKey(t *testing.T) {
	var tries attempts
	for range freeAttempts {
		tries.start("dika")
	}
	if tries.start("dika") == 0 {
		t.Error("dika does not have to wait")
	}
	if wait := tries.start("sari"); wait != 0 {
		t.Errorf("sari has to wait %v", wait)
	}
}

func TestAttemptsAreForgotten(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var tries attempts
		for range freeAttempts {
			tries.start("succeeds")
			tries.start("gives up")
		}

		tries.succeed("succeeds")
		if wait := tries.start("succeeds"); wait != 0 {
			t.Errorf("has to wait %v after the right password", wait)
		}

		time.Sleep(attemptsMemory + time.Second)
		tries.start("someone else")
		if _, remembered := tries.byKey["gives up"]; remembered {
			t.Error("old attempts stay in memory")
		}
	})
}
