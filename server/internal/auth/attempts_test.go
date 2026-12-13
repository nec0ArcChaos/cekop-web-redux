package auth

import (
	"testing"
	"testing/synctest"
	"time"
)

var (
	dika = source{username: "dika", address: "192.168.1.10"}
	sari = source{username: "sari", address: "192.168.1.10"}
)

func TestAttemptsWaitLongerEachTime(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		var tries attempts
		for i := range freeAttempts {
			if wait := tries.start(dika); wait != 0 {
				t.Fatalf("attempt %d has to wait %v", i+1, wait)
			}
		}

		for _, want := range []time.Duration{30 * time.Second, time.Minute, 2 * time.Minute, 4 * time.Minute, 8 * time.Minute, 16 * time.Minute, 16 * time.Minute} {
			if got := tries.start(dika); got != want {
				t.Fatalf("wait = %v, want %v", got, want)
			}
			time.Sleep(want)
			if got := tries.start(dika); got != 0 {
				t.Fatalf("still has to wait %v afterwards", got)
			}
		}
	})
}

func TestAttemptsAreCountedPerSource(t *testing.T) {
	var tries attempts
	for range freeAttempts {
		tries.start(dika)
	}
	if tries.start(dika) == 0 {
		t.Error("dika does not have to wait")
	}
	for _, other := range []source{sari, {username: "dika", address: "192.168.1.11"}} {
		if wait := tries.start(other); wait != 0 {
			t.Errorf("%v has to wait %v", other, wait)
		}
	}
}

func TestAttemptsAreForgotten(t *testing.T) {
	tests := map[string]func(*attempts){
		"right password": func(tries *attempts) { tries.succeed(dika) },
		"password reset": func(tries *attempts) { tries.forget(dika.username) },
		"after an hour":  func(*attempts) { time.Sleep(attemptsMemory + time.Second) },
	}
	for name, forget := range tests {
		t.Run(name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				var tries attempts
				for range freeAttempts {
					tries.start(dika)
				}
				forget(&tries)

				tries.start(sari)
				if _, remembered := tries.bySource[dika]; remembered {
					t.Error("the attempts stay in memory")
				}
			})
		})
	}
}
