package auth

import (
	"sync"
	"time"
)

const (
	freeAttempts   = 5 // before the first wait
	firstWait      = 30 * time.Second
	maxDoublings   = 5 // the longest wait is 16 minutes
	attemptsMemory = time.Hour
)

// attempts makes every further try wait longer after several wrong passwords.
type attempts struct {
	mu    sync.Mutex
	byKey map[string]attempt
}

type attempt struct {
	count int
	last  time.Time
	next  time.Time // no new try before this moment
}

// start counts a try before its password is checked, so many tries at the same
// moment do not slip through. If the result is not zero, that is how long to
// wait first.
func (a *attempts) start(key string) time.Duration {
	a.mu.Lock()
	defer a.mu.Unlock()

	now := time.Now()
	for other, entry := range a.byKey {
		if now.Sub(entry.last) > attemptsMemory {
			delete(a.byKey, other)
		}
	}

	entry := a.byKey[key]
	if wait := entry.next.Sub(now); wait > 0 {
		return wait
	}
	entry.count++
	entry.last = now
	if extra := entry.count - freeAttempts; extra >= 0 {
		entry.next = now.Add(firstWait << min(extra, maxDoublings))
	}
	if a.byKey == nil {
		a.byKey = map[string]attempt{}
	}
	a.byKey[key] = entry
	return 0
}

// succeed forgets the earlier tries.
func (a *attempts) succeed(key string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.byKey, key)
}
