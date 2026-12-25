package main

import (
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	roleAdmin  = "admin"
	roleMember = "member"

	sessionTTL        = 180 * 24 * time.Hour
	sessionTouchEvery = time.Hour

	minPasswordLen = 8
	maxPasswordLen = 72
	maxUsernameLen = 64
	maxDisplayLen  = 80
	maxDeviceLen   = 200
)

// User is an account. PasswordHash is never serialized.
type User struct {
	ID           string    `json:"id"`
	Username     string    `json:"username"`
	DisplayName  string    `json:"displayName"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"`
	Disabled     bool      `json:"disabled"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

func (u User) public() User {
	u.PasswordHash = ""
	u.CreatedAt = normTime(u.CreatedAt)
	u.UpdatedAt = normTime(u.UpdatedAt)
	return u
}

func (u User) isAdmin() bool {
	return u.Role == roleAdmin && !u.Disabled
}

// Session is one signed-in device. The raw token is never stored.
type Session struct {
	ID          string
	TokenHash   string
	UserID      string
	DeviceLabel string
	CreatedAt   time.Time
	LastSeenAt  time.Time
	ExpiresAt   time.Time
	Revoked     bool
}

// DirectoryUser is the id/name pair clients cache for attribution labels.
type DirectoryUser struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
}

func normalizeUsername(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", fmt.Errorf("username is required")
	}
	if utf8.RuneCountInString(name) > maxUsernameLen {
		return "", fmt.Errorf("username is too long")
	}
	for _, r := range name {
		if r < 32 || r == 127 {
			return "", fmt.Errorf("username contains invalid characters")
		}
	}
	return name, nil
}

func normalizeDisplayName(raw, fallback string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		name = fallback
	}
	if name == "" {
		return "", fmt.Errorf("display name is required")
	}
	if utf8.RuneCountInString(name) > maxDisplayLen {
		return "", fmt.Errorf("display name is too long")
	}
	return name, nil
}

func normalizeRole(raw string) (string, error) {
	role := strings.ToLower(strings.TrimSpace(raw))
	if role == "" {
		return roleMember, nil
	}
	if role != roleAdmin && role != roleMember {
		return "", fmt.Errorf("role must be admin or member")
	}
	return role, nil
}

func validatePassword(password string) error {
	if password == "" {
		return fmt.Errorf("password is required")
	}
	if len(password) < minPasswordLen {
		return fmt.Errorf("password must be at least %d characters", minPasswordLen)
	}
	if len(password) > maxPasswordLen {
		return fmt.Errorf("password is too long")
	}
	return nil
}

func clipDevice(raw string) string {
	label := strings.TrimSpace(raw)
	if utf8.RuneCountInString(label) > maxDeviceLen {
		runes := []rune(label)
		label = string(runes[:maxDeviceLen])
	}
	return label
}
