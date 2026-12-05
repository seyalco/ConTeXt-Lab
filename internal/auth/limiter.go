package auth

import (
	"crypto/rand"
	"encoding/hex"
	"sync"
	"time"
)

// newID returns a 128 bit random identifier in lowercase hex. Random IDs avoid
// leaking creation order or count, which sequential IDs would.
func newID() (string, error) {
	buffer := make([]byte, 16)
	if _, err := rand.Read(buffer); err != nil {
		return "", err
	}
	return hex.EncodeToString(buffer), nil
}

// Limiter is a sliding-window rate limiter keyed by an arbitrary string, such
// as a username or a client address. It exists to make password guessing
// expensive without locking out a legitimate user after one typo.
type Limiter struct {
	mu      sync.Mutex
	hits    map[string][]time.Time
	limit   int
	window  time.Duration
	lastGC  time.Time
}

// NewLimiter allows limit events per window for each key.
func NewLimiter(limit int, window time.Duration) *Limiter {
	return &Limiter{
		hits:   map[string][]time.Time{},
		limit:  limit,
		window: window,
	}
}

// Allow records an attempt. It reports whether the attempt is permitted and,
// when it is not, how long the caller should wait before retrying.
func (l *Limiter) Allow(key string) (bool, time.Duration) {
	now := time.Now()

	l.mu.Lock()
	defer l.mu.Unlock()
	l.gc(now)

	cutoff := now.Add(-l.window)
	kept := l.hits[key][:0]
	for _, at := range l.hits[key] {
		if at.After(cutoff) {
			kept = append(kept, at)
		}
	}
	l.hits[key] = kept

	if len(kept) >= l.limit {
		retry := kept[0].Add(l.window).Sub(now)
		if retry < 0 {
			retry = 0
		}
		return false, retry
	}
	l.hits[key] = append(l.hits[key], now)
	return true, 0
}

// Reset clears a key's history, called after a successful login so a user who
// mistyped a password twice is not punished for it afterwards.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.hits, key)
}

// gc drops keys whose whole window has elapsed. It runs at most once per
// window, so an Allow call stays cheap under load.
func (l *Limiter) gc(now time.Time) {
	if now.Sub(l.lastGC) < l.window {
		return
	}
	l.lastGC = now
	cutoff := now.Add(-l.window)
	for key, times := range l.hits {
		kept := times[:0]
		for _, at := range times {
			if at.After(cutoff) {
				kept = append(kept, at)
			}
		}
		if len(kept) == 0 {
			delete(l.hits, key)
		} else {
			l.hits[key] = kept
		}
	}
}
