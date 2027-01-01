package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode/utf8"
)

var itemTypes = map[string]struct{}{
	"clothes":     {},
	"documents":   {},
	"electronics": {},
	"groceries":   {},
	"household":   {},
	"tools":       {},
	"furniture":   {},
}

// Item is one inventory row. JSON names match the PWA and are stable for a
// future native client. updatedAt is the client's last-write-wins clock.
// deletedAt is a soft-delete tombstone; null means the row is live.
// syncRev is assigned by the server and is the incremental pull cursor.
// pendingSync is a client-only flag and is ignored if a push includes it.
// createdBy and updatedBy are stamped by the server from the session and
// any client-claimed values are ignored. Existing rows stay null.
type Item struct {
	ID            string          `json:"id"`
	Type          string          `json:"type"`
	Name          string          `json:"name"`
	Location      string          `json:"location"`
	Quantity      float64         `json:"quantity"`
	Notes         string          `json:"notes"`
	Fields        json.RawMessage `json:"fields"`
	CreatedAt     time.Time       `json:"createdAt"`
	UpdatedAt     time.Time       `json:"updatedAt"`
	DeletedAt     *time.Time      `json:"deletedAt"`
	CreatedBy     *string         `json:"createdBy"`
	UpdatedBy     *string         `json:"updatedBy"`
	CreatedByName string          `json:"createdByName,omitempty"`
	UpdatedByName string          `json:"updatedByName,omitempty"`
	SyncRev       int64           `json:"syncRev,omitempty"`
}

func (it Item) MarshalJSON() ([]byte, error) {
	type alias Item
	out := alias(it)
	out.CreatedAt = normTime(out.CreatedAt)
	out.UpdatedAt = normTime(out.UpdatedAt)
	if out.DeletedAt != nil {
		t := normTime(*out.DeletedAt)
		out.DeletedAt = &t
	}
	out.Fields = canonicalFields(out.Fields)
	out.CreatedBy = cloneStringPtr(out.CreatedBy)
	out.UpdatedBy = cloneStringPtr(out.UpdatedBy)
	return json.Marshal(out)
}

func cloneStringPtr(v *string) *string {
	if v == nil || strings.TrimSpace(*v) == "" {
		return nil
	}
	s := *v
	return &s
}

func stringPtr(v string) *string {
	if strings.TrimSpace(v) == "" {
		return nil
	}
	s := v
	return &s
}

func normTime(t time.Time) time.Time {
	if t.IsZero() {
		return t
	}
	return t.UTC().Truncate(time.Microsecond)
}

func validateItem(it Item, index int) error {
	prefix := fmt.Sprintf("item %d", index)
	if strings.TrimSpace(it.ID) == "" {
		return fmt.Errorf("%s: id is required", prefix)
	}
	if utf8.RuneCountInString(it.ID) > 80 {
		return fmt.Errorf("%s: id is too long", prefix)
	}
	if _, ok := itemTypes[it.Type]; !ok {
		return fmt.Errorf("%s: type must be clothes, documents, electronics, groceries, household, tools, or furniture", prefix)
	}
	if strings.TrimSpace(it.Name) == "" {
		return fmt.Errorf("%s: name is required", prefix)
	}
	if it.UpdatedAt.IsZero() {
		return fmt.Errorf("%s: updatedAt is required", prefix)
	}
	if it.CreatedAt.IsZero() {
		return fmt.Errorf("%s: createdAt is required", prefix)
	}
	if math.IsNaN(it.Quantity) || math.IsInf(it.Quantity, 0) || it.Quantity < 0 {
		return fmt.Errorf("%s: quantity must be a number 0 or greater", prefix)
	}
	limits := []struct {
		name string
		val  string
		max  int
	}{
		{"name", it.Name, 500},
		{"location", it.Location, 500},
		{"notes", it.Notes, 20000},
	}
	for _, f := range limits {
		if utf8.RuneCountInString(f.val) > f.max {
			return fmt.Errorf("%s: %s is too long", prefix, f.name)
		}
	}
	if err := validateFields(it.Fields); err != nil {
		return fmt.Errorf("%s: %w", prefix, err)
	}
	return nil
}

func validateFields(raw json.RawMessage) error {
	if len(bytes.TrimSpace(raw)) == 0 || string(bytes.TrimSpace(raw)) == "null" {
		return nil
	}
	if len(raw) > 64<<10 {
		return fmt.Errorf("fields is too large")
	}
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return fmt.Errorf("fields must be a JSON object")
	}
	if obj == nil {
		return fmt.Errorf("fields must be a JSON object")
	}
	if len(obj) > 40 {
		return fmt.Errorf("fields has too many keys")
	}
	return nil
}

// decide is last-write-wins on updatedAt.
// A strictly newer client write replaces the stored row (including tombstones
// and resurrections). An identical replay is unchanged and does not allocate a
// new sync cursor. An equal or older write that differs keeps the stored row.
func decide(existing *Item, incoming Item) (store bool, status string) {
	if existing == nil {
		return true, "accepted"
	}
	in := normTime(incoming.UpdatedAt)
	have := normTime(existing.UpdatedAt)
	if in.After(have) {
		return true, "accepted"
	}
	if in.Equal(have) && samePayload(*existing, incoming) {
		return false, "unchanged"
	}
	return false, "conflict"
}

func samePayload(a, b Item) bool {
	if a.Type != b.Type || a.Name != b.Name || a.Location != b.Location ||
		a.Quantity != b.Quantity || a.Notes != b.Notes {
		return false
	}
	if !normTime(a.CreatedAt).Equal(normTime(b.CreatedAt)) {
		return false
	}
	if !sameDeleted(a.DeletedAt, b.DeletedAt) {
		return false
	}
	return bytes.Equal(canonicalFields(a.Fields), canonicalFields(b.Fields))
}

func stampItem(existing *Item, incoming Item, actor *User) Item {
	incoming.CreatedByName = ""
	incoming.UpdatedByName = ""
	if actor == nil {
		if existing != nil {
			incoming.CreatedBy = cloneStringPtr(existing.CreatedBy)
			incoming.UpdatedBy = cloneStringPtr(existing.UpdatedBy)
		} else {
			incoming.CreatedBy = nil
			incoming.UpdatedBy = nil
		}
		return incoming
	}
	id := actor.ID
	if existing == nil || existing.CreatedBy == nil {
		incoming.CreatedBy = stringPtr(id)
	} else {
		incoming.CreatedBy = cloneStringPtr(existing.CreatedBy)
	}
	incoming.UpdatedBy = stringPtr(id)
	return incoming
}

func sameDeleted(a, b *time.Time) bool {
	if a == nil || a.IsZero() {
		return b == nil || b.IsZero()
	}
	if b == nil || b.IsZero() {
		return false
	}
	return normTime(*a).Equal(normTime(*b))
}

func canonicalFields(raw json.RawMessage) json.RawMessage {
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

// PushResult is one row of a push response. Item is set only when the server
// copy won, so the client can replace its local row.
type PushResult struct {
	ID      string `json:"id"`
	Status  string `json:"status"`
	SyncRev int64  `json:"syncRev,omitempty"`
	Item    *Item  `json:"item,omitempty"`
}

// PullPage is an incremental read. Cursor is the syncRev of the last row in
// this page, or Since when the page is empty. Clients must advance their
// cursor only from a pull, never from a push: a push cursor can skip rows
// another device wrote earlier.
type PullPage struct {
	Since   int64  `json:"since"`
	Cursor  int64  `json:"cursor"`
	HasMore bool   `json:"hasMore"`
	Items   []Item `json:"items"`
}
