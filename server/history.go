package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"
)

var historyActions = map[string]struct{}{
	"create":  {},
	"update":  {},
	"delete":  {},
	"restore": {},
}

// HistoryEntry is one item edit. The server stamps userId from the session
// and ignores any client-claimed user id.
type HistoryEntry struct {
	ID               string          `json:"id"`
	ItemID           string          `json:"itemId"`
	UserID           *string         `json:"userId"`
	UserDisplayName  string          `json:"userDisplayName,omitempty"`
	Action           string          `json:"action"`
	At               time.Time       `json:"at"`
	ReceivedAt       time.Time       `json:"receivedAt,omitempty"`
	Changes          json.RawMessage `json:"changes"`
	AttributedOnSync bool            `json:"attributedOnSync,omitempty"`
	SyncRev          int64           `json:"syncRev,omitempty"`
}

func (e HistoryEntry) MarshalJSON() ([]byte, error) {
	type alias HistoryEntry
	out := alias(e)
	out.At = normTime(out.At)
	if !out.ReceivedAt.IsZero() {
		out.ReceivedAt = normTime(out.ReceivedAt)
	}
	out.Changes = canonicalChanges(out.Changes)
	return json.Marshal(out)
}

type HistoryPushResult struct {
	ID      string `json:"id"`
	Status  string `json:"status"`
	SyncRev int64  `json:"syncRev,omitempty"`
}

type HistoryPage struct {
	Since   int64          `json:"since"`
	Cursor  int64          `json:"cursor"`
	HasMore bool           `json:"hasMore"`
	History []HistoryEntry `json:"history"`
}

func validateHistory(e HistoryEntry, index int) error {
	prefix := fmt.Sprintf("history %d", index)
	if strings.TrimSpace(e.ID) == "" {
		return fmt.Errorf("%s: id is required", prefix)
	}
	if utf8.RuneCountInString(e.ID) > 80 {
		return fmt.Errorf("%s: id is too long", prefix)
	}
	if strings.TrimSpace(e.ItemID) == "" {
		return fmt.Errorf("%s: itemId is required", prefix)
	}
	if utf8.RuneCountInString(e.ItemID) > 80 {
		return fmt.Errorf("%s: itemId is too long", prefix)
	}
	if _, ok := historyActions[e.Action]; !ok {
		return fmt.Errorf("%s: action must be create, update, delete, or restore", prefix)
	}
	if e.At.IsZero() {
		return fmt.Errorf("%s: at is required", prefix)
	}
	if err := validateChanges(e.Changes); err != nil {
		return fmt.Errorf("%s: %w", prefix, err)
	}
	return nil
}

func validateChanges(raw json.RawMessage) error {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		return nil
	}
	if len(raw) > 64<<10 {
		return fmt.Errorf("changes is too large")
	}
	var obj map[string]any
	if err := json.Unmarshal(trimmed, &obj); err != nil || obj == nil {
		return fmt.Errorf("changes must be a JSON object")
	}
	if len(obj) > 80 {
		return fmt.Errorf("changes has too many keys")
	}
	return nil
}

func canonicalChanges(raw json.RawMessage) json.RawMessage {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || string(trimmed) == "null" {
		return json.RawMessage(`{}`)
	}
	var obj map[string]any
	if err := json.Unmarshal(trimmed, &obj); err != nil || obj == nil {
		return json.RawMessage(`{}`)
	}
	out, err := json.Marshal(obj)
	if err != nil {
		return json.RawMessage(`{}`)
	}
	return out
}

func cloneHistory(e HistoryEntry) HistoryEntry {
	out := e
	if e.UserID != nil {
		id := *e.UserID
		out.UserID = &id
	}
	if len(e.Changes) > 0 {
		out.Changes = append([]byte(nil), e.Changes...)
	} else {
		out.Changes = []byte(`{}`)
	}
	return out
}

func normalizeHistory(e HistoryEntry) HistoryEntry {
	e = cloneHistory(e)
	e.At = normTime(e.At)
	e.Changes = canonicalChanges(e.Changes)
	e.SyncRev = 0
	e.ReceivedAt = time.Time{}
	e.UserDisplayName = ""
	return e
}
