package main

import (
	"context"
	"encoding/json"
	"errors"
	"sort"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresStore persists items in PostgreSQL. Push locks rows in id order
// and applies the same decide() rules as MemoryStore.
type PostgresStore struct {
	pool *pgxpool.Pool
}

func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore {
	return &PostgresStore{pool: pool}
}

func (p *PostgresStore) Ping(ctx context.Context) error {
	var one int
	return p.pool.QueryRow(ctx, "SELECT 1").Scan(&one)
}

func (p *PostgresStore) Push(ctx context.Context, incoming []Item, actor *User) ([]PushResult, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	ids := make([]string, 0, len(incoming))
	seen := map[string]struct{}{}
	for _, it := range incoming {
		if _, ok := seen[it.ID]; ok {
			continue
		}
		seen[it.ID] = struct{}{}
		ids = append(ids, it.ID)
	}
	sort.Strings(ids)

	locked := make(map[string]*Item, len(ids))
	for _, id := range ids {
		row, err := scanItem(tx.QueryRow(ctx, selectItemSQL+` WHERE i.id = $1 FOR UPDATE OF i`, id))
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return nil, err
		}
		locked[id] = &row
	}

	results := make([]PushResult, 0, len(incoming))
	for _, raw := range incoming {
		in := normalizeStored(raw)
		existing := locked[in.ID]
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
		in = stampItem(existing, in, actor)
		var rev int64
		if err := tx.QueryRow(ctx, `SELECT nextval('items_sync_rev_seq')`).Scan(&rev); err != nil {
			return nil, err
		}
		in.SyncRev = rev
		if existing == nil {
			if err := insertItem(ctx, tx, in); err != nil {
				return nil, err
			}
		} else if err := updateItem(ctx, tx, in); err != nil {
			return nil, err
		}
		stored := cloneItem(in)
		locked[in.ID] = &stored
		results = append(results, PushResult{ID: in.ID, Status: "accepted", SyncRev: rev})
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return results, nil
}

func (p *PostgresStore) Pull(ctx context.Context, since int64, limit int) (PullPage, error) {
	limit = clampLimit(limit)
	rows, err := p.pool.Query(ctx, selectItemSQL+` WHERE i.sync_rev > $1 ORDER BY i.sync_rev ASC LIMIT $2`, since, limit+1)
	if err != nil {
		return PullPage{}, err
	}
	defer rows.Close()
	page := PullPage{Since: since, Cursor: since, Items: []Item{}}
	for rows.Next() {
		it, err := scanItem(rows)
		if err != nil {
			return PullPage{}, err
		}
		page.Items = append(page.Items, it)
	}
	if err := rows.Err(); err != nil {
		return PullPage{}, err
	}
	if len(page.Items) > limit {
		page.HasMore = true
		page.Items = page.Items[:limit]
	}
	if len(page.Items) > 0 {
		page.Cursor = page.Items[len(page.Items)-1].SyncRev
	}
	return page, nil
}

const itemCols = `i.id, i.type, i.name, i.location, i.quantity, i.notes, i.fields::text,
	i.created_at, i.updated_at, i.deleted_at, i.sync_rev, i.created_by, i.updated_by,
	COALESCE(cu.display_name, ''), COALESCE(uu.display_name, '')`

const selectItemSQL = `SELECT ` + itemCols + ` FROM items i
	LEFT JOIN users cu ON cu.id = i.created_by
	LEFT JOIN users uu ON uu.id = i.updated_by`

type rowScanner interface {
	Scan(dest ...any) error
}

func scanItem(row rowScanner) (Item, error) {
	var it Item
	var fields *string
	var deleted *time.Time
	var createdBy, updatedBy *string
	err := row.Scan(
		&it.ID, &it.Type, &it.Name, &it.Location, &it.Quantity, &it.Notes, &fields,
		&it.CreatedAt, &it.UpdatedAt, &deleted, &it.SyncRev, &createdBy, &updatedBy,
		&it.CreatedByName, &it.UpdatedByName,
	)
	if err != nil {
		return Item{}, err
	}
	it.CreatedAt = normTime(it.CreatedAt)
	it.UpdatedAt = normTime(it.UpdatedAt)
	if deleted != nil && !deleted.IsZero() {
		t := normTime(*deleted)
		it.DeletedAt = &t
	}
	it.CreatedBy = cloneStringPtr(createdBy)
	it.UpdatedBy = cloneStringPtr(updatedBy)
	if fields != nil && *fields != "" && *fields != "null" {
		it.Fields = canonicalFields(json.RawMessage(*fields))
	} else {
		it.Fields = json.RawMessage(`{}`)
	}
	return it, nil
}

func insertItem(ctx context.Context, tx pgx.Tx, it Item) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO items (
			id, type, name, location, quantity, notes, fields,
			created_at, updated_at, deleted_at, sync_rev, created_by, updated_by
		) VALUES (
			$1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13
		)`,
		it.ID, it.Type, it.Name, it.Location, it.Quantity, it.Notes, string(canonicalFields(it.Fields)),
		it.CreatedAt, it.UpdatedAt, it.DeletedAt, it.SyncRev, it.CreatedBy, it.UpdatedBy,
	)
	return err
}

func updateItem(ctx context.Context, tx pgx.Tx, it Item) error {
	_, err := tx.Exec(ctx, `
		UPDATE items SET
			type = $2, name = $3, location = $4, quantity = $5, notes = $6,
			fields = $7::jsonb, created_at = $8, updated_at = $9, deleted_at = $10, sync_rev = $11,
			created_by = $12, updated_by = $13
		WHERE id = $1`,
		it.ID, it.Type, it.Name, it.Location, it.Quantity, it.Notes,
		string(canonicalFields(it.Fields)), it.CreatedAt, it.UpdatedAt, it.DeletedAt, it.SyncRev,
		it.CreatedBy, it.UpdatedBy,
	)
	return err
}
