package main

import (
	"context"
	"sort"
	"sync"
)

// Store is the sync database. MemoryStore backs the HTTP tests. PostgresStore
// applies the same last-write-wins rules inside a row lock.
type Store interface {
	Ping(ctx context.Context) error
	Push(ctx context.Context, items []Item) ([]PushResult, error)
	Pull(ctx context.Context, since int64, limit int) (PullPage, error)
}

const (
	defaultPullLimit = 500
	maxPullLimit     = 2000
	maxPushBatch     = 1000
)

// MemoryStore is an in-process sync database. It is safe for concurrent use.
type MemoryStore struct {
	mu   sync.Mutex
	rev  int64
	rows map[string]Item
	ping error
}

func NewMemoryStore() *MemoryStore {
	return &MemoryStore{rows: map[string]Item{}}
}

func (m *MemoryStore) Ping(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.ping
}

func (m *MemoryStore) Push(ctx context.Context, incoming []Item) ([]PushResult, error) {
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
				winner := cloneItem(*existing)
				res.Item = &winner
			}
			results = append(results, res)
			continue
		}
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
			all = append(all, cloneItem(it))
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
	return it
}

func cloneItem(it Item) Item {
	out := it
	if it.DeletedAt != nil {
		t := *it.DeletedAt
		out.DeletedAt = &t
	}
	if len(it.Fields) > 0 {
		out.Fields = append([]byte(nil), it.Fields...)
	} else {
		out.Fields = []byte(`{}`)
	}
	return out
}
