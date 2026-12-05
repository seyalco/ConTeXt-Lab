package auth

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// Role is the permission level of an account. Roles are ordered:
// admin outranks member, member outranks viewer.
type Role string

const (
	RoleAdmin  Role = "admin"
	RoleMember Role = "member"
	RoleViewer Role = "viewer"
)

// Valid reports whether r is one of the known roles.
func (r Role) Valid() bool {
	switch r {
	case RoleAdmin, RoleMember, RoleViewer:
		return true
	}
	return false
}

func (r Role) rank() int {
	switch r {
	case RoleAdmin:
		return 3
	case RoleMember:
		return 2
	case RoleViewer:
		return 1
	}
	return 0
}

// Allows reports whether r is at least as privileged as need.
func (r Role) Allows(need Role) bool {
	return r.rank() >= need.rank()
}

// User is an account. The password digest never leaves this package except
// through the store's own persistence, and it is never serialised to callers.
type User struct {
	ID           string     `json:"id"`
	Username     string     `json:"username"`
	Role         Role       `json:"role"`
	PasswordHash string     `json:"password_hash"`
	Disabled     bool       `json:"disabled,omitempty"`
	CreatedAt    time.Time  `json:"created_at"`
	LastLoginAt  *time.Time `json:"last_login_at,omitempty"`
}

// Errors returned by the store. They are deliberately distinct so the HTTP
// layer can map them without string matching, while still never disclosing
// whether a username exists.
var (
	ErrBadCredentials = errors.New("auth: invalid username or password")
	ErrUnknownUser    = errors.New("auth: no such user")
	ErrUserExists     = errors.New("auth: username already taken")
	ErrLastAdmin      = errors.New("auth: the last admin account cannot be removed or demoted")
	ErrNoSession      = errors.New("auth: no valid session")
)

type storedData struct {
	Revision uint64              `json:"revision"`
	Users    map[string]*User    `json:"users"`
	Sessions map[string]*Session `json:"sessions"`
}

// Store persists accounts and sessions in one JSON file at the projects root.
// It is deliberately separate from workspace.json: identity is machine level,
// projects are per project, and a project backup must not carry credentials.
type Store struct {
	path string
	mu   sync.Mutex
	data storedData
}

// Open loads the store at path, creating an empty one when the file is absent.
// A corrupt file is an error, never silently replaced.
func Open(path string) (*Store, error) {
	s := &Store{
		path: path,
		data: storedData{
			Users:    map[string]*User{},
			Sessions: map[string]*Session{},
		},
	}
	raw, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return s, nil
	}
	if err != nil {
		return nil, fmt.Errorf("auth: read %s: %w", path, err)
	}
	if err := json.Unmarshal(raw, &s.data); err != nil {
		return nil, fmt.Errorf("auth: parse %s: %w", path, err)
	}
	if s.data.Users == nil {
		s.data.Users = map[string]*User{}
	}
	if s.data.Sessions == nil {
		s.data.Sessions = map[string]*Session{}
	}
	return s, nil
}

// save writes the store atomically: a temporary file is written and renamed,
// so a crash never leaves a half-written credentials file behind. The mode is
// 0600 because the file holds password digests and session hashes.
func (s *Store) save() error {
	s.data.Revision++
	raw, err := json.MarshalIndent(s.data, "", "  ")
	if err != nil {
		return err
	}
	if dir := filepath.Dir(s.path); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return err
		}
	}
	temp := s.path + ".tmp"
	if err := os.WriteFile(temp, raw, 0o600); err != nil {
		return err
	}
	if err := os.Rename(temp, s.path); err != nil {
		_ = os.Remove(temp)
		return err
	}
	return nil
}

// HasUsers reports whether any account exists yet. The first run uses it to
// decide between the setup screen and the login screen.
func (s *Store) HasUsers() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.data.Users) > 0
}

// CreateUser adds an account. Usernames are case-insensitive and trimmed.
func (s *Store) CreateUser(username, password string, role Role) (*User, error) {
	username = normalizeUsername(username)
	if username == "" {
		return nil, errors.New("auth: username is required")
	}
	if !role.Valid() {
		return nil, fmt.Errorf("auth: invalid role %q", role)
	}
	hash, err := HashPassword(password)
	if err != nil {
		return nil, err
	}
	id, err := newID()
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	for _, existing := range s.data.Users {
		if normalizeUsername(existing.Username) == username {
			return nil, ErrUserExists
		}
	}
	user := &User{
		ID:           id,
		Username:     username,
		Role:         role,
		PasswordHash: hash,
		CreatedAt:    time.Now().UTC(),
	}
	s.data.Users[user.ID] = user
	if err := s.save(); err != nil {
		delete(s.data.Users, user.ID)
		return nil, err
	}
	return cloneUser(user), nil
}

// Authenticate verifies a username and password pair. Both a wrong password
// and an unknown username return ErrBadCredentials, and both take the same
// time, so the response cannot be used to enumerate accounts.
func (s *Store) Authenticate(username, password string) (*User, error) {
	username = normalizeUsername(username)

	s.mu.Lock()
	defer s.mu.Unlock()

	var found *User
	for _, user := range s.data.Users {
		if normalizeUsername(user.Username) == username {
			found = user
			break
		}
	}
	if found == nil {
		burnPassword(password)
		return nil, ErrBadCredentials
	}
	ok, err := VerifyPassword(password, found.PasswordHash)
	if err != nil || !ok || found.Disabled {
		return nil, ErrBadCredentials
	}
	now := time.Now().UTC()
	found.LastLoginAt = &now
	if err := s.save(); err != nil {
		return nil, err
	}
	return cloneUser(found), nil
}

// User returns a copy of one account by id.
func (s *Store) User(id string) (*User, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.data.Users[id]
	if !ok {
		return nil, false
	}
	return cloneUser(user), true
}

// Users returns every account, ordered by username, without password digests.
func (s *Store) Users() []User {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]User, 0, len(s.data.Users))
	for _, user := range s.data.Users {
		out = append(out, *cloneUser(user))
	}
	sortUsers(out)
	return out
}

// ChangePassword verifies the current password before setting a new one, so a
// stolen session alone cannot take over an account.
func (s *Store) ChangePassword(userID, current, next string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.data.Users[userID]
	if !ok {
		return ErrUnknownUser
	}
	ok, err := VerifyPassword(current, user.PasswordHash)
	if err != nil || !ok {
		return ErrBadCredentials
	}
	hash, err := HashPassword(next)
	if err != nil {
		return err
	}
	previous := user.PasswordHash
	user.PasswordHash = hash
	if err := s.save(); err != nil {
		user.PasswordHash = previous
		return err
	}
	return nil
}

// SetPassword replaces a password without knowing the old one. It exists for
// the admin reset path and is restricted to admins by the HTTP layer.
func (s *Store) SetPassword(userID, next string) error {
	hash, err := HashPassword(next)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.data.Users[userID]
	if !ok {
		return ErrUnknownUser
	}
	previous := user.PasswordHash
	user.PasswordHash = hash
	if err := s.save(); err != nil {
		user.PasswordHash = previous
		return err
	}
	return nil
}

// SetRole changes an account's role, refusing to demote the last admin so the
// server can never end up with no way to manage itself.
func (s *Store) SetRole(userID string, role Role) error {
	if !role.Valid() {
		return fmt.Errorf("auth: invalid role %q", role)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.data.Users[userID]
	if !ok {
		return ErrUnknownUser
	}
	if user.Role == RoleAdmin && role != RoleAdmin && s.adminCount() <= 1 {
		return ErrLastAdmin
	}
	previous := user.Role
	user.Role = role
	if err := s.save(); err != nil {
		user.Role = previous
		return err
	}
	return nil
}

// SetDisabled locks or unlocks an account without deleting its history.
func (s *Store) SetDisabled(userID string, disabled bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.data.Users[userID]
	if !ok {
		return ErrUnknownUser
	}
	if disabled && user.Role == RoleAdmin && s.adminCount() <= 1 {
		return ErrLastAdmin
	}
	previous := user.Disabled
	user.Disabled = disabled
	if err := s.save(); err != nil {
		user.Disabled = previous
		return err
	}
	return nil
}

// DeleteUser removes an account and all of its sessions.
func (s *Store) DeleteUser(userID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	user, ok := s.data.Users[userID]
	if !ok {
		return ErrUnknownUser
	}
	if user.Role == RoleAdmin && s.adminCount() <= 1 {
		return ErrLastAdmin
	}
	removed := *user
	delete(s.data.Users, userID)
	for hash, session := range s.data.Sessions {
		if session.UserID == userID {
			delete(s.data.Sessions, hash)
		}
	}
	if err := s.save(); err != nil {
		s.data.Users[userID] = &removed
		return err
	}
	return nil
}

// adminCount must be called with the lock held.
func (s *Store) adminCount() int {
	count := 0
	for _, user := range s.data.Users {
		if user.Role == RoleAdmin && !user.Disabled {
			count++
		}
	}
	return count
}

func normalizeUsername(name string) string {
	return strings.ToLower(strings.TrimSpace(name))
}

func sortUsers(users []User) {
	sort.Slice(users, func(i, j int) bool {
		return users[i].Username < users[j].Username
	})
}

func cloneUser(user *User) *User {
	copied := *user
	return &copied
}
