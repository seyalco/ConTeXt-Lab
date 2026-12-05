package auth

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestPasswordRoundTrip(t *testing.T) {
	hash, err := HashPassword("correct horse battery staple")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	if !strings.HasPrefix(hash, "$argon2id$v=") {
		t.Fatalf("unexpected digest format: %s", hash)
	}
	ok, err := VerifyPassword("correct horse battery staple", hash)
	if err != nil || !ok {
		t.Fatalf("expected match, got ok=%v err=%v", ok, err)
	}
	ok, err = VerifyPassword("wrong password", hash)
	if err != nil {
		t.Fatalf("VerifyPassword: %v", err)
	}
	if ok {
		t.Fatal("wrong password must not verify")
	}
}

func TestPasswordSaltIsFresh(t *testing.T) {
	first, err := HashPassword("correct horse battery staple")
	if err != nil {
		t.Fatal(err)
	}
	second, err := HashPassword("correct horse battery staple")
	if err != nil {
		t.Fatal(err)
	}
	if first == second {
		t.Fatal("same password must produce different digests")
	}
}

func TestPasswordRejectsWeak(t *testing.T) {
	if _, err := HashPassword("short"); !errors.Is(err, ErrWeakPassword) {
		t.Fatalf("want ErrWeakPassword, got %v", err)
	}
}

func TestVerifyRejectsMalformedDigest(t *testing.T) {
	for _, digest := range []string{"", "plain", "$argon2id$", "$bcrypt$x", "$argon2i$v=19$m=1,t=1,p=1$aa$bb"} {
		if ok, err := VerifyPassword("anything", digest); ok || !errors.Is(err, ErrInvalidHash) {
			t.Fatalf("digest %q: ok=%v err=%v, want ErrInvalidHash", digest, ok, err)
		}
	}
}

func newTestStore(t *testing.T) *Store {
	t.Helper()
	store, err := Open(filepath.Join(t.TempDir(), "users.json"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	return store
}

func TestCreateAndAuthenticate(t *testing.T) {
	store := newTestStore(t)
	if store.HasUsers() {
		t.Fatal("fresh store must report no users")
	}
	user, err := store.CreateUser("Ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatalf("CreateUser: %v", err)
	}
	if !store.HasUsers() {
		t.Fatal("store must report users after creation")
	}
	if user.Username != "ada" {
		t.Fatalf("username must be normalised, got %q", user.Username)
	}

	// Case and whitespace must not create a second identity.
	if _, err := store.CreateUser("  ADA ", "another good password", RoleMember); !errors.Is(err, ErrUserExists) {
		t.Fatalf("duplicate username: want ErrUserExists, got %v", err)
	}

	got, err := store.Authenticate("ADA", "correct horse battery staple")
	if err != nil {
		t.Fatalf("Authenticate: %v", err)
	}
	if got.ID != user.ID {
		t.Fatalf("wrong user: %s", got.ID)
	}
	if got.LastLoginAt == nil {
		t.Fatal("successful login must record LastLoginAt")
	}
}

func TestAuthenticateDoesNotDistinguishUnknownUser(t *testing.T) {
	store := newTestStore(t)
	if _, err := store.CreateUser("ada", "correct horse battery staple", RoleAdmin); err != nil {
		t.Fatal(err)
	}
	_, wrongPassword := store.Authenticate("ada", "not the password")
	_, unknownUser := store.Authenticate("nobody", "not the password")
	if !errors.Is(wrongPassword, ErrBadCredentials) || !errors.Is(unknownUser, ErrBadCredentials) {
		t.Fatalf("both paths must return ErrBadCredentials: %v / %v", wrongPassword, unknownUser)
	}
}

func TestDisabledAccountCannotAuthenticate(t *testing.T) {
	store := newTestStore(t)
	user, err := store.CreateUser("ada", "correct horse battery staple", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.SetDisabled(user.ID, true); err != nil {
		t.Fatalf("SetDisabled: %v", err)
	}
	if _, err := store.Authenticate("ada", "correct horse battery staple"); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("disabled account: want ErrBadCredentials, got %v", err)
	}
}

func TestChangePasswordRequiresCurrent(t *testing.T) {
	store := newTestStore(t)
	user, err := store.CreateUser("ada", "correct horse battery staple", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.ChangePassword(user.ID, "wrong password", "a brand new password"); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("want ErrBadCredentials, got %v", err)
	}
	if err := store.ChangePassword(user.ID, "correct horse battery staple", "a brand new password"); err != nil {
		t.Fatalf("ChangePassword: %v", err)
	}
	if _, err := store.Authenticate("ada", "a brand new password"); err != nil {
		t.Fatalf("new password must authenticate: %v", err)
	}
}

func TestSessionLifecycle(t *testing.T) {
	store := newTestStore(t)
	user, err := store.CreateUser("ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}

	raw, session, err := store.CreateSession(user.ID, SessionMeta{UserAgent: "phone", IP: "10.0.0.1", TTL: time.Minute})
	if err != nil {
		t.Fatalf("CreateSession: %v", err)
	}
	if raw == "" || session.TokenHash == "" {
		t.Fatal("session must carry a raw token and a stored hash")
	}
	if raw == session.TokenHash {
		t.Fatal("raw token must never be stored verbatim")
	}

	got, gotUser, err := store.LookupSession(raw)
	if err != nil {
		t.Fatalf("LookupSession: %v", err)
	}
	if got.UserID != user.ID || gotUser.ID != user.ID {
		t.Fatal("session resolved to the wrong identity")
	}

	if err := store.RevokeSession(raw); err != nil {
		t.Fatalf("RevokeSession: %v", err)
	}
	if _, _, err := store.LookupSession(raw); !errors.Is(err, ErrNoSession) {
		t.Fatalf("revoked session: want ErrNoSession, got %v", err)
	}
}

func TestExpiredSessionIsPruned(t *testing.T) {
	store := newTestStore(t)
	user, err := store.CreateUser("ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	raw, _, err := store.CreateSession(user.ID, SessionMeta{TTL: -time.Minute})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.LookupSession(raw); !errors.Is(err, ErrNoSession) {
		t.Fatalf("expired session: want ErrNoSession, got %v", err)
	}
	if len(store.Sessions(user.ID)) != 0 {
		t.Fatal("expired session must be pruned")
	}
}

func TestRevokeAllSessions(t *testing.T) {
	store := newTestStore(t)
	user, err := store.CreateUser("ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	var tokens []string
	for i := 0; i < 3; i++ {
		raw, _, err := store.CreateSession(user.ID, SessionMeta{TTL: time.Hour})
		if err != nil {
			t.Fatal(err)
		}
		tokens = append(tokens, raw)
	}
	removed, err := store.RevokeUserSessions(user.ID)
	if err != nil {
		t.Fatalf("RevokeUserSessions: %v", err)
	}
	if removed != 3 {
		t.Fatalf("removed %d sessions, want 3", removed)
	}
	for _, raw := range tokens {
		if _, _, err := store.LookupSession(raw); !errors.Is(err, ErrNoSession) {
			t.Fatalf("token still live after revoke-all: %v", err)
		}
	}
}

func TestRoles(t *testing.T) {
	cases := []struct {
		have, need Role
		want       bool
	}{
		{RoleAdmin, RoleViewer, true},
		{RoleAdmin, RoleAdmin, true},
		{RoleMember, RoleViewer, true},
		{RoleMember, RoleAdmin, false},
		{RoleViewer, RoleMember, false},
		{Role("ghost"), RoleViewer, false},
	}
	for _, c := range cases {
		if got := c.have.Allows(c.need); got != c.want {
			t.Errorf("%s allows %s = %v, want %v", c.have, c.need, got, c.want)
		}
	}
	if Role("ghost").Valid() {
		t.Error("unknown role must not be valid")
	}
}

func TestLastAdminIsProtected(t *testing.T) {
	store := newTestStore(t)
	admin, err := store.CreateUser("ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.SetRole(admin.ID, RoleMember); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("demoting the last admin: want ErrLastAdmin, got %v", err)
	}
	if err := store.SetDisabled(admin.ID, true); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("disabling the last admin: want ErrLastAdmin, got %v", err)
	}
	if err := store.DeleteUser(admin.ID); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("deleting the last admin: want ErrLastAdmin, got %v", err)
	}

	second, err := store.CreateUser("grace", "another good password", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	// A successor exists, so demotion is allowed.
	if err := store.SetRole(admin.ID, RoleViewer); err != nil {
		t.Fatalf("demoting an admin with a successor: %v", err)
	}
	// grace is now the only admin, so it becomes protected.
	if err := store.DeleteUser(second.ID); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("deleting the now-last admin: want ErrLastAdmin, got %v", err)
	}
	// Restoring a second admin unprotects grace again.
	if err := store.SetRole(admin.ID, RoleAdmin); err != nil {
		t.Fatalf("re-promoting an admin: %v", err)
	}
	if err := store.DeleteUser(second.ID); err != nil {
		t.Fatalf("deleting a non-last admin: %v", err)
	}
}

func TestDeletingUserDropsItsSessions(t *testing.T) {
	store := newTestStore(t)
	keep, err := store.CreateUser("ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	going, err := store.CreateUser("grace", "another good password", RoleMember)
	if err != nil {
		t.Fatal(err)
	}
	live, _, err := store.CreateSession(keep.ID, SessionMeta{TTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	victim, _, err := store.CreateSession(going.ID, SessionMeta{TTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}
	if err := store.DeleteUser(going.ID); err != nil {
		t.Fatalf("DeleteUser: %v", err)
	}
	if _, _, err := store.LookupSession(victim); !errors.Is(err, ErrNoSession) {
		t.Fatalf("deleted user's session must be gone, got %v", err)
	}
	if _, _, err := store.LookupSession(live); err != nil {
		t.Fatalf("unrelated session must survive, got %v", err)
	}
}

func TestStorePersistsAcrossOpen(t *testing.T) {
	path := filepath.Join(t.TempDir(), "users.json")
	first, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	user, err := first.CreateUser("ada", "correct horse battery staple", RoleAdmin)
	if err != nil {
		t.Fatal(err)
	}
	raw, _, err := first.CreateSession(user.ID, SessionMeta{TTL: time.Hour})
	if err != nil {
		t.Fatal(err)
	}

	second, err := Open(path)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	if _, err := second.Authenticate("ada", "correct horse battery staple"); err != nil {
		t.Fatalf("credentials must survive a restart: %v", err)
	}
	if _, _, err := second.LookupSession(raw); err != nil {
		t.Fatalf("session must survive a restart: %v", err)
	}

	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if perm := info.Mode().Perm(); perm != 0o600 {
		t.Fatalf("credentials file mode = %o, want 600", perm)
	}
}

func TestCorruptStoreIsRejected(t *testing.T) {
	path := filepath.Join(t.TempDir(), "users.json")
	if err := os.WriteFile(path, []byte("{not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(path); err == nil {
		t.Fatal("corrupt store must be rejected, not replaced")
	}
}

func TestLimiter(t *testing.T) {
	limiter := NewLimiter(3, time.Minute)
	for i := 0; i < 3; i++ {
		if ok, _ := limiter.Allow("ada"); !ok {
			t.Fatalf("attempt %d unexpectedly blocked", i+1)
		}
	}
	ok, retry := limiter.Allow("ada")
	if ok {
		t.Fatal("fourth attempt within the window must be blocked")
	}
	if retry <= 0 || retry > time.Minute {
		t.Fatalf("retry = %v, want within (0, 1m]", retry)
	}
	// A different key is unaffected.
	if ok, _ := limiter.Allow("grace"); !ok {
		t.Fatal("limiter must be per key")
	}
	limiter.Reset("ada")
	if ok, _ := limiter.Allow("ada"); !ok {
		t.Fatal("Reset must clear a key's history")
	}
}

func TestAuditLog(t *testing.T) {
	audit := OpenAudit(filepath.Join(t.TempDir(), "audit.log"))
	events, err := audit.Recent(10)
	if err != nil || len(events) != 0 {
		t.Fatalf("empty log: events=%v err=%v", events, err)
	}
	for i := 0; i < 3; i++ {
		if err := audit.Record(Event{Actor: "ada", Action: "login", OK: true}); err != nil {
			t.Fatalf("Record: %v", err)
		}
	}
	events, err = audit.Recent(2)
	if err != nil {
		t.Fatalf("Recent: %v", err)
	}
	if len(events) != 2 {
		t.Fatalf("Recent(2) returned %d events, want 2", len(events))
	}
	if events[0].Actor != "ada" || events[0].Action != "login" || events[0].Time.IsZero() {
		t.Fatalf("unexpected event: %+v", events[0])
	}
}
