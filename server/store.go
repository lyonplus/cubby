package main

import (
	"context"
	"errors"
	"sort"
	"strings"
	"sync"
	"time"
)

var (
	errNotFound      = errors.New("not found")
	errUsernameTaken = errors.New("username is already taken")
)

// Store is the sync database plus users, sessions, and item history.
// MemoryStore backs the HTTP tests. PostgresStore applies the same rules
// inside a row lock.
type Store interface {
	Ping(ctx context.Context) error
	Push(ctx context.Context, items []Item, actor *User) ([]PushResult, error)
	Pull(ctx context.Context, since int64, limit int) (PullPage, error)
	PushHistory(ctx context.Context, entries []HistoryEntry, actor *User) ([]HistoryPushResult, error)
	PullHistory(ctx context.Context, since int64, limit int) (HistoryPage, error)

	CreateUser(ctx context.Context, user User) (User, error)
	UserByUsername(ctx context.Context, username string) (User, error)
	UserByID(ctx context.Context, id string) (User, error)
	ListUsers(ctx context.Context) ([]User, error)
	UpdateUser(ctx context.Context, user User) (User, error)
	CountActiveAdmins(ctx context.Context) (int, error)
	Directory(ctx context.Context) ([]DirectoryUser, error)

	CreateSession(ctx context.Context, session Session) error
	SessionByTokenHash(ctx context.Context, tokenHash string) (Session, User, error)
	TouchSession(ctx context.Context, id string, lastSeen, expires time.Time) error
	RevokeSession(ctx context.Context, id string) error
	RevokeUserSessions(ctx context.Context, userID string) error
}

const (
	defaultPullLimit = 500
	maxPullLimit     = 2000
	maxPushBatch     = 1000
)

// MemoryStore is an in-process sync database. It is safe for concurrent use.
type MemoryStore struct {
	mu       sync.Mutex
	rev      int64
	histRev  int64
	rows     map[string]Item
	history  map[string]HistoryEntry
	users    map[string]User
	sessions map[string]Session
	ping     error
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{
		rows:     map[string]Item{},
		history:  map[string]HistoryEntry{},
		users:    map[string]User{},
		sessions: map[string]Session{},
	}
}

func (m *MemoryStore) Ping(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.ping
}

func (m *MemoryStore) Push(ctx context.Context, incoming []Item, actor *User) ([]PushResult, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	results := make([]PushResult, 0, len(incoming))
	for _, raw := range incoming {
		in := normalizeStored(raw)
		var existing *Item
		if cur, ok := m.rows[in.ID]; ok {
			copy := cloneItem(cur)
			existing = &copy
		}
		store, status := decide(existing, in)
		if !store {
			res := PushResult{ID: in.ID, Status: status, SyncRev: existing.SyncRev}
			if status == "conflict" {
				winner := m.withNamesLocked(cloneItem(*existing))
				res.Item = &winner
			}
			results = append(results, res)
			continue
		}
		in = stampItem(existing, in, actor)
		m.rev++
		in.SyncRev = m.rev
		m.rows[in.ID] = in
		results = append(results, PushResult{ID: in.ID, Status: "accepted", SyncRev: in.SyncRev})
	}
	return results, nil
}

func (m *MemoryStore) Pull(ctx context.Context, since int64, limit int) (PullPage, error) {
	if err := ctx.Err(); err != nil {
		return PullPage{}, err
	}
	limit = clampLimit(limit)
	m.mu.Lock()
	defer m.mu.Unlock()
	all := make([]Item, 0, len(m.rows))
	for _, it := range m.rows {
		if it.SyncRev > since {
			all = append(all, m.withNamesLocked(cloneItem(it)))
		}
	}
	sort.Slice(all, func(i, j int) bool {
		if all[i].SyncRev == all[j].SyncRev {
			return all[i].ID < all[j].ID
		}
		return all[i].SyncRev < all[j].SyncRev
	})
	page := PullPage{Since: since, Cursor: since, Items: []Item{}}
	if len(all) > limit {
		page.HasMore = true
		all = all[:limit]
	}
	if len(all) > 0 {
		page.Cursor = all[len(all)-1].SyncRev
		page.Items = all
	}
	return page, nil
}

func (m *MemoryStore) PushHistory(ctx context.Context, entries []HistoryEntry, actor *User) ([]HistoryPushResult, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now().UTC()
	results := make([]HistoryPushResult, 0, len(entries))
	for _, raw := range entries {
		in := normalizeHistory(raw)
		if existing, ok := m.history[in.ID]; ok {
			results = append(results, HistoryPushResult{ID: in.ID, Status: "unchanged", SyncRev: existing.SyncRev})
			continue
		}
		if actor != nil {
			in.UserID = stringPtr(actor.ID)
		} else {
			in.UserID = nil
		}
		in.ReceivedAt = now
		m.histRev++
		in.SyncRev = m.histRev
		m.history[in.ID] = in
		results = append(results, HistoryPushResult{ID: in.ID, Status: "accepted", SyncRev: in.SyncRev})
	}
	return results, nil
}

func (m *MemoryStore) PullHistory(ctx context.Context, since int64, limit int) (HistoryPage, error) {
	if err := ctx.Err(); err != nil {
		return HistoryPage{}, err
	}
	limit = clampLimit(limit)
	m.mu.Lock()
	defer m.mu.Unlock()
	all := make([]HistoryEntry, 0, len(m.history))
	for _, e := range m.history {
		if e.SyncRev > since {
			all = append(all, m.withHistoryNameLocked(cloneHistory(e)))
		}
	}
	sort.Slice(all, func(i, j int) bool {
		if all[i].SyncRev == all[j].SyncRev {
			return all[i].ID < all[j].ID
		}
		return all[i].SyncRev < all[j].SyncRev
	})
	page := HistoryPage{Since: since, Cursor: since, History: []HistoryEntry{}}
	if len(all) > limit {
		page.HasMore = true
		all = all[:limit]
	}
	if len(all) > 0 {
		page.Cursor = all[len(all)-1].SyncRev
		page.History = all
	}
	return page, nil
}

func (m *MemoryStore) CreateUser(ctx context.Context, user User) (User, error) {
	if err := ctx.Err(); err != nil {
		return User{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, existing := range m.users {
		if !existing.Disabled && strings.EqualFold(existing.Username, user.Username) {
			return User{}, errUsernameTaken
		}
	}
	m.users[user.ID] = user
	return user.public(), nil
}

func (m *MemoryStore) UserByUsername(ctx context.Context, username string) (User, error) {
	if err := ctx.Err(); err != nil {
		return User{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	var disabled *User
	for _, user := range m.users {
		if !strings.EqualFold(user.Username, username) {
			continue
		}
		if !user.Disabled {
			return user, nil
		}
		copy := user
		disabled = &copy
	}
	if disabled != nil {
		return *disabled, nil
	}
	return User{}, errNotFound
}

func (m *MemoryStore) UserByID(ctx context.Context, id string) (User, error) {
	if err := ctx.Err(); err != nil {
		return User{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	user, ok := m.users[id]
	if !ok {
		return User{}, errNotFound
	}
	return user, nil
}

func (m *MemoryStore) ListUsers(ctx context.Context) ([]User, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]User, 0, len(m.users))
	for _, user := range m.users {
		if user.Disabled {
			continue
		}
		out = append(out, user.public())
	}
	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i].Username) < strings.ToLower(out[j].Username)
	})
	return out, nil
}

func (m *MemoryStore) UpdateUser(ctx context.Context, user User) (User, error) {
	if err := ctx.Err(); err != nil {
		return User{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.users[user.ID]; !ok {
		return User{}, errNotFound
	}
	m.users[user.ID] = user
	return user.public(), nil
}

func (m *MemoryStore) CountActiveAdmins(ctx context.Context) (int, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	n := 0
	for _, user := range m.users {
		if user.Role == roleAdmin && !user.Disabled {
			n++
		}
	}
	return n, nil
}

func (m *MemoryStore) Directory(ctx context.Context) ([]DirectoryUser, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]DirectoryUser, 0, len(m.users))
	for _, user := range m.users {
		out = append(out, DirectoryUser{ID: user.ID, Username: user.Username, DisplayName: user.DisplayName})
	}
	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i].DisplayName) < strings.ToLower(out[j].DisplayName)
	})
	return out, nil
}

func (m *MemoryStore) CreateSession(ctx context.Context, session Session) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sessions[session.ID] = session
	return nil
}

func (m *MemoryStore) SessionByTokenHash(ctx context.Context, tokenHash string) (Session, User, error) {
	if err := ctx.Err(); err != nil {
		return Session{}, User{}, err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, session := range m.sessions {
		if tokenHashEqual(session.TokenHash, tokenHash) {
			user, ok := m.users[session.UserID]
			if !ok {
				return Session{}, User{}, errNotFound
			}
			return session, user, nil
		}
	}
	return Session{}, User{}, errNotFound
}

func (m *MemoryStore) TouchSession(ctx context.Context, id string, lastSeen, expires time.Time) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	session, ok := m.sessions[id]
	if !ok {
		return errNotFound
	}
	session.LastSeenAt = lastSeen
	session.ExpiresAt = expires
	m.sessions[id] = session
	return nil
}

func (m *MemoryStore) RevokeSession(ctx context.Context, id string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	session, ok := m.sessions[id]
	if !ok {
		return errNotFound
	}
	session.Revoked = true
	m.sessions[id] = session
	return nil
}

func (m *MemoryStore) RevokeUserSessions(ctx context.Context, userID string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for id, session := range m.sessions {
		if session.UserID == userID {
			session.Revoked = true
			m.sessions[id] = session
		}
	}
	return nil
}

func (m *MemoryStore) withNamesLocked(it Item) Item {
	if it.CreatedBy != nil {
		if user, ok := m.users[*it.CreatedBy]; ok {
			it.CreatedByName = user.DisplayName
		}
	}
	if it.UpdatedBy != nil {
		if user, ok := m.users[*it.UpdatedBy]; ok {
			it.UpdatedByName = user.DisplayName
		}
	}
	return it
}

func (m *MemoryStore) withHistoryNameLocked(e HistoryEntry) HistoryEntry {
	if e.UserID != nil {
		if user, ok := m.users[*e.UserID]; ok {
			e.UserDisplayName = user.DisplayName
		}
	}
	return e
}

func clampLimit(limit int) int {
	if limit <= 0 {
		return defaultPullLimit
	}
	if limit > maxPullLimit {
		return maxPullLimit
	}
	return limit
}

func normalizeStored(it Item) Item {
	it = cloneItem(it)
	it.CreatedAt = normTime(it.CreatedAt)
	it.UpdatedAt = normTime(it.UpdatedAt)
	if it.DeletedAt != nil {
		if it.DeletedAt.IsZero() {
			it.DeletedAt = nil
		} else {
			t := normTime(*it.DeletedAt)
			it.DeletedAt = &t
		}
	}
	it.Fields = canonicalFields(it.Fields)
	it.SyncRev = 0
	it.CreatedByName = ""
	it.UpdatedByName = ""
	return it
}

func cloneItem(it Item) Item {
	out := it
	if it.DeletedAt != nil {
		t := *it.DeletedAt
		out.DeletedAt = &t
	}
	out.CreatedBy = cloneStringPtr(it.CreatedBy)
	out.UpdatedBy = cloneStringPtr(it.UpdatedBy)
	if len(it.Fields) > 0 {
		out.Fields = append([]byte(nil), it.Fields...)
	} else {
		out.Fields = []byte(`{}`)
	}
	return out
}
