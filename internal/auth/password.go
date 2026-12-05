package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"

	"golang.org/x/crypto/argon2"
)

// Argon2id parameters, following the OWASP password storage guidance:
// 64 MiB of memory, 3 iterations, 4 lanes, 32 byte key, 16 byte salt.
const (
	argonIterations uint32 = 3
	argonMemoryKiB   uint32 = 64 * 1024
	argonThreads     uint8  = 4
	argonKeyLen      uint32 = 32
	argonSaltLen            = 16
	minPasswordLen         = 8
)

// ErrInvalidHash means the stored digest is not a parseable argon2id digest.
var ErrInvalidHash = errors.New("auth: invalid password hash")

// ErrWeakPassword is returned when a password fails the minimum length rule.
var ErrWeakPassword = fmt.Errorf("auth: password must be at least %d characters", minPasswordLen)

// HashPassword returns a PHC formatted argon2id digest:
//
//	$argon2id$v=19$m=65536,t=3,p=4$<salt>$<key>
//
// The salt is fresh for every call, so hashing the same password twice
// produces two different digests.
func HashPassword(password string) (string, error) {
	if len(password) < minPasswordLen {
		return "", ErrWeakPassword
	}
	salt := make([]byte, argonSaltLen)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("auth: generate salt: %w", err)
	}
	key := argon2.IDKey([]byte(password), salt, argonIterations, argonMemoryKiB, argonThreads, argonKeyLen)
	return fmt.Sprintf(
		"$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, argonMemoryKiB, argonIterations, argonThreads,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key),
	), nil
}

// VerifyPassword reports whether password matches the stored digest.
// The comparison runs in constant time so response timing does not reveal
// how much of a digest matched.
func VerifyPassword(password, encoded string) (bool, error) {
	version, memory, iterations, threads, salt, want, err := parseDigest(encoded)
	if err != nil {
		return false, err
	}
	if version != argon2.Version {
		return false, ErrInvalidHash
	}
	got := argon2.IDKey([]byte(password), salt, iterations, memory, threads, uint32(len(want)))
	return subtle.ConstantTimeCompare(got, want) == 1, nil
}

func parseDigest(encoded string) (version int, memory, iterations uint32, threads uint8, salt, key []byte, err error) {
	// "", "argon2id", "v=19", "m=..,t=..,p=..", salt, key
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[0] != "" || parts[1] != "argon2id" {
		return 0, 0, 0, 0, nil, nil, ErrInvalidHash
	}
	version, convErr := strconv.Atoi(strings.TrimPrefix(parts[2], "v="))
	if convErr != nil {
		return 0, 0, 0, 0, nil, nil, ErrInvalidHash
	}
	var parsed [3]uint64
	seen := 0
	for _, field := range strings.Split(parts[3], ",") {
		keyValue := strings.SplitN(field, "=", 2)
		if len(keyValue) != 2 {
			return 0, 0, 0, 0, nil, nil, ErrInvalidHash
		}
		value, convErr := strconv.ParseUint(keyValue[1], 10, 32)
		if convErr != nil {
			return 0, 0, 0, 0, nil, nil, ErrInvalidHash
		}
		switch keyValue[0] {
		case "m":
			parsed[0], seen = value, seen+1
		case "t":
			parsed[1], seen = value, seen+1
		case "p":
			parsed[2], seen = value, seen+1
		default:
			return 0, 0, 0, 0, nil, nil, ErrInvalidHash
		}
	}
	if seen != 3 || parsed[0] == 0 || parsed[1] == 0 || parsed[2] == 0 {
		return 0, 0, 0, 0, nil, nil, ErrInvalidHash
	}
	if salt, err = base64.RawStdEncoding.DecodeString(parts[4]); err != nil {
		return 0, 0, 0, 0, nil, nil, ErrInvalidHash
	}
	if key, err = base64.RawStdEncoding.DecodeString(parts[5]); err != nil {
		return 0, 0, 0, 0, nil, nil, ErrInvalidHash
	}
	if len(salt) == 0 || len(key) == 0 {
		return 0, 0, 0, 0, nil, nil, ErrInvalidHash
	}
	return version, uint32(parsed[0]), uint32(parsed[1]), uint8(parsed[2]), salt, key, nil
}

// dummyDigest is hashed once on first use so that authenticating an unknown
// user costs the same time as authenticating a real one. Without it, response
// timing discloses which usernames exist.
var (
	dummyDigest     string
	dummyDigestErr  error
	dummyDigestOnce sync.Once
)

// burnPassword performs a full argon2id verification against a fixed digest.
// The result is discarded; only the elapsed time matters.
func burnPassword(password string) {
	dummyDigestOnce.Do(func() {
		dummyDigest, dummyDigestErr = HashPassword("timing-equaliser-not-a-real-secret")
	})
	if dummyDigestErr == nil {
		_, _ = VerifyPassword(password, dummyDigest)
	}
}
