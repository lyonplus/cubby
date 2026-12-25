package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
)

// passwordCost is bcrypt.DefaultCost in production. Tests lower it.
var passwordCost = bcrypt.DefaultCost

func hashPassword(password string) (string, error) {
	if err := validatePassword(password); err != nil {
		return "", err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), passwordCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

func checkPassword(hash, password string) bool {
	if hash == "" {
		// Keep a compare running so a missing user is not cheaper than a bad password.
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash(), []byte(password))
		return false
	}
	err := bcrypt.CompareHashAndPassword([]byte(hash), []byte(password))
	return err == nil
}

var (
	dummyOnce sync.Once
	dummyHash []byte
)

func dummyPasswordHash() []byte {
	dummyOnce.Do(func() {
		h, err := bcrypt.GenerateFromPassword([]byte("cubby-dummy-password"), passwordCost)
		if err != nil {
			dummyHash = []byte("$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy")
			return
		}
		dummyHash = h
	})
	return dummyHash
}

func newID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:]), nil
}

func newSessionToken() (raw string, hash string, err error) {
	var b [32]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", "", err
	}
	raw = base64.RawURLEncoding.EncodeToString(b[:])
	return raw, hashToken(raw), nil
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func tokenHashEqual(a, b string) bool {
	if len(a) != len(b) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

// loginLimiter is a small in-memory backoff keyed by username and client IP.
type loginLimiter struct {
	mu      sync.Mutex
	entries map[string]*limitEntry
	now     func() time.Time
}

type limitEntry struct {
	fails    int
	blocked  time.Time
	lastFail time.Time
}

func newLoginLimiter() *loginLimiter {
	return &loginLimiter{entries: map[string]*limitEntry{}, now: time.Now}
}

func (l *loginLimiter) key(username, ip string) string {
	return strings.ToLower(username) + "|" + ip
}

func (l *loginLimiter) allow(username, ip string) (ok bool, retry time.Duration) {
	if l == nil {
		return true, 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	e := l.entries[l.key(username, ip)]
	if e == nil {
		return true, 0
	}
	if now.Before(e.blocked) {
		return false, e.blocked.Sub(now)
	}
	return true, 0
}

func (l *loginLimiter) fail(username, ip string) time.Duration {
	if l == nil {
		return 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	k := l.key(username, ip)
	e := l.entries[k]
	if e == nil {
		e = &limitEntry{}
		l.entries[k] = e
	}
	if !e.lastFail.IsZero() && now.Sub(e.lastFail) > 15*time.Minute {
		e.fails = 0
	}
	e.fails++
	e.lastFail = now
	wait := backoffFor(e.fails)
	if wait > 0 {
		e.blocked = now.Add(wait)
	}
	return wait
}

func (l *loginLimiter) succeed(username, ip string) {
	if l == nil {
		return
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.entries, l.key(username, ip))
}

func backoffFor(fails int) time.Duration {
	switch {
	case fails < 5:
		return 0
	case fails == 5:
		return time.Second
	case fails == 6:
		return 2 * time.Second
	case fails == 7:
		return 4 * time.Second
	case fails == 8:
		return 8 * time.Second
	default:
		return 30 * time.Second
	}
}
