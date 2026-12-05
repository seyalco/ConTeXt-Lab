package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"sort"
	"time"
)

// SessionTTL is how long a session stays valid without activity. A shorter
// window is safer on a shared server; "log out everywhere" covers theft.
const SessionTTL = 30 * 24 * time.Hour

const sessionTokenBytes = 32

// Session is one logged-in device. Only the SHA-256 of the token is stored, so
// a leaked credentials file cannot be replayed as a live session.
type Session struct {
	TokenHash string    `json:"token_hash"`
	UserID    string    `json:"user_id"`
	CreatedAt time.Time `json:"created_at"`
	ExpiresAt time.Time `json:"expires_at"`
	UserAgent string    `json:"user_agent,omitempty"`
	IP        string    `json:"ip,omitempty"`
}

// SessionMeta describes the device a session is created for.
type SessionMeta struct {
	UserAgent string
	IP        string
	TTL       time.Duration
}

// CreateSession issues a raw session token. The raw value is returned once and
// is the only copy; it goes straight into an httpOnly cookie.
func (s *Store) CreateSession(userID string, meta SessionMeta) (string, *Session, error) {
	ttl := meta.TTL
	// Only an unset TTL falls back to the default. A negative value is kept as
	// given, which yields an already-expired session: callers that misuse it
	// fail closed rather than silently getting a long-lived session.
	if ttl == 0 {
		ttl = SessionTTL
	}
	buffer := make([]byte, sessionTokenBytes)
	if _, err := rand.Read(buffer); err != nil {
		return "", nil, fmt.Errorf("auth: generate session token: %w", err)
	}
	raw := base64.RawURLEncoding.EncodeToString(buffer)
	now := time.Now().UTC()
	session := &Session{
		TokenHash: hashToken(raw),
		UserID:    userID,
		CreatedAt: now,
		ExpiresAt: now.Add(ttl),
		UserAgent: meta.UserAgent,
		IP:        meta.IP,
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.data.Users[userID]; !ok {
		return "", nil, ErrUnknownUser
	}
	s.data.Sessions[session.TokenHash] = session
	if err := s.save(); err != nil {
		delete(s.data.Sessions, session.TokenHash)
		return "", nil, err
	}
	return raw, cloneSession(session), nil
}

// LookupSession resolves a raw token to a live session and its user. Expired
// or orphaned sessions are pruned as they are found.
func (s *Store) LookupSession(raw string) (*Session, *User, error) {
	if raw == "" {
		return nil, nil, ErrNoSession
	}
	hash := hashToken(raw)

	s.mu.Lock()
	defer s.mu.Unlock()
	session, ok := s.data.Sessions[hash]
	if !ok {
		return nil, nil, ErrNoSession
	}
	if !session.ExpiresAt.After(time.Now()) {
		delete(s.data.Sessions, hash)
		_ = s.save()
		return nil, nil, ErrNoSession
	}
	user, ok := s.data.Users[session.UserID]
	if !ok || user.Disabled {
		return nil, nil, ErrNoSession
	}
	return cloneSession(session), cloneUser(user), nil
}

// RevokeSession invalidates one device.
func (s *Store) RevokeSession(raw string) error {
	if raw == "" {
		return ErrNoSession
	}
	hash := hashToken(raw)

	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.data.Sessions[hash]; !ok {
		return ErrNoSession
	}
	delete(s.data.Sessions, hash)
	return s.save()
}

// RevokeUserSessions implements "log out of all devices" and returns how many
// sessions were ended.
func (s *Store) RevokeUserSessions(userID string) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	removed := 0
	for hash, session := range s.data.Sessions {
		if session.UserID == userID {
			delete(s.data.Sessions, hash)
			removed++
		}
	}
	if removed == 0 {
		return 0, nil
	}
	return removed, s.save()
}

// Sessions lists a user's live sessions, newest first.
func (s *Store) Sessions(userID string) []Session {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	out := make([]Session, 0, len(s.data.Sessions))
	for _, session := range s.data.Sessions {
		if session.UserID == userID && session.ExpiresAt.After(now) {
			out = append(out, *cloneSession(session))
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].CreatedAt.After(out[j].CreatedAt) })
	return out
}

// PurgeExpired drops expired sessions and returns how many were removed. It
// keeps the credentials file from growing without bound on a long-lived server.
func (s *Store) PurgeExpired() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now()
	removed := 0
	for hash, session := range s.data.Sessions {
		if !session.ExpiresAt.After(now) {
			delete(s.data.Sessions, hash)
			removed++
		}
	}
	if removed > 0 {
		_ = s.save()
	}
	return removed
}

// hashToken maps a raw token to its stored form. SHA-256 is sufficient here:
// tokens are 256 bits of entropy, so there is nothing to brute force.
func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

func cloneSession(session *Session) *Session {
	copied := *session
	return &copied
}
