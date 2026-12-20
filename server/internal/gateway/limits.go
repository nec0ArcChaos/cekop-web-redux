package gateway

import (
	"math"
	"net/http"
	"net/netip"
	"strconv"
	"sync"
	"time"
)

// maxVisitors keeps a flood of visitors from filling the memory. Once this many
// are known, new ones have to wait.
const maxVisitors = 10_000

// limits keep a visitor from asking too much. Asking whether a session is free
// is cheap, but every request that is sent takes a session, which the staff have
// to give back by hand. The real customers of a small café send one or two.
type limits struct {
	reads, sends *limit
	now          func() time.Time
}

func newLimits(now func() time.Time) *limits {
	return &limits{
		reads: newLimit(30, 2*time.Second),
		sends: newLimit(5, 12*time.Minute),
		now:   now,
	}
}

func (l *limits) apply(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		limit, message := l.reads, "Terlalu sering. Coba lagi sebentar lagi."
		if r.Method == http.MethodPost {
			limit, message = l.sends, "Kamu sudah beberapa kali mengirim. Coba lagi nanti, atau kabari kami lewat WhatsApp."
		}
		if wait := limit.take(visitorOf(r), l.now()); wait > 0 {
			w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
			writeError(w, http.StatusTooManyRequests, message)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// limit lets a visitor send a few requests at once, and after that one every so
// often. For each visitor it keeps the moment from which they may send that many
// at once again. Every request moves it one step further.
type limit struct {
	burst int
	every time.Duration

	mu      sync.Mutex
	free    map[string]time.Time
	sweptAt time.Time
}

func newLimit(burst int, every time.Duration) *limit {
	return &limit{burst: burst, every: every, free: map[string]time.Time{}}
}

// take returns zero if the visitor may go ahead, or else how long to wait.
func (l *limit) take(visitor string, now time.Time) time.Duration {
	l.mu.Lock()
	defer l.mu.Unlock()

	// Visitors who may send all at once again are the same as new ones.
	if now.Sub(l.sweptAt) >= time.Minute {
		for known, free := range l.free {
			if !free.After(now) {
				delete(l.free, known)
			}
		}
		l.sweptAt = now
	}
	free, known := l.free[visitor]
	if !known && len(l.free) >= maxVisitors {
		return time.Minute
	}

	if free.Before(now) {
		free = now
	}
	free = free.Add(l.every)
	if wait := free.Sub(now) - time.Duration(l.burst)*l.every; wait > 0 {
		return wait
	}
	l.free[visitor] = free
	return 0
}

// visitorOf returns who sent a request. Behind the Cloudflare tunnel, every
// request comes from cloudflared on this computer, and the header says who sent
// it. Only then is the header believed: anyone else can write in it what they
// like.
func visitorOf(r *http.Request) string {
	address, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	sender := address.Addr().Unmap().WithZone("")
	if sender.IsLoopback() {
		if forwarded, err := netip.ParseAddr(r.Header.Get("CF-Connecting-IP")); err == nil {
			sender = forwarded.Unmap().WithZone("")
		}
	}
	// A home or a phone often has a whole block of IPv6 addresses to itself.
	if sender.Is6() {
		block, _ := sender.Prefix(64)
		return block.String()
	}
	return sender.String()
}
