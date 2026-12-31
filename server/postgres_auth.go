package main

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func (p *PostgresStore) CreateUser(ctx context.Context, user User) (User, error) {
	_, err := p.pool.Exec(ctx, `
		INSERT INTO users (id, username, display_name, password_hash, role, disabled, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		user.ID, user.Username, user.DisplayName, user.PasswordHash, user.Role, user.Disabled, user.CreatedAt, user.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return User{}, errUsernameTaken
		}
		return User{}, err
	}
	return user.public(), nil
}

func (p *PostgresStore) UserByUsername(ctx context.Context, username string) (User, error) {
	return scanUser(p.pool.QueryRow(ctx, userSelect+` WHERE lower(username) = lower($1) ORDER BY disabled ASC, created_at DESC LIMIT 1`, username))
}

func (p *PostgresStore) UserByID(ctx context.Context, id string) (User, error) {
	return scanUser(p.pool.QueryRow(ctx, userSelect+` WHERE id = $1`, id))
}

func (p *PostgresStore) ListUsers(ctx context.Context) ([]User, error) {
	rows, err := p.pool.Query(ctx, userSelect+` WHERE disabled = FALSE ORDER BY lower(username)`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []User{}
	for rows.Next() {
		user, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, user.public())
	}
	return out, rows.Err()
}

func (p *PostgresStore) UpdateUser(ctx context.Context, user User) (User, error) {
	tag, err := p.pool.Exec(ctx, `
		UPDATE users SET display_name = $2, password_hash = $3, role = $4, disabled = $5, updated_at = $6
		WHERE id = $1`,
		user.ID, user.DisplayName, user.PasswordHash, user.Role, user.Disabled, user.UpdatedAt,
	)
	if err != nil {
		return User{}, err
	}
	if tag.RowsAffected() == 0 {
		return User{}, errNotFound
	}
	return user.public(), nil
}

func (p *PostgresStore) CountActiveAdmins(ctx context.Context) (int, error) {
	var n int
	err := p.pool.QueryRow(ctx, `SELECT count(*) FROM users WHERE role = 'admin' AND disabled = FALSE`).Scan(&n)
	return n, err
}

func (p *PostgresStore) Directory(ctx context.Context) ([]DirectoryUser, error) {
	rows, err := p.pool.Query(ctx, `SELECT id, username, display_name FROM users ORDER BY lower(display_name), lower(username)`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []DirectoryUser{}
	for rows.Next() {
		var u DirectoryUser
		if err := rows.Scan(&u.ID, &u.Username, &u.DisplayName); err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

func (p *PostgresStore) CreateSession(ctx context.Context, session Session) error {
	_, err := p.pool.Exec(ctx, `
		INSERT INTO sessions (id, token_hash, user_id, device_label, created_at, last_seen_at, expires_at, revoked)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		session.ID, session.TokenHash, session.UserID, session.DeviceLabel,
		session.CreatedAt, session.LastSeenAt, session.ExpiresAt, session.Revoked,
	)
	return err
}

func (p *PostgresStore) SessionByTokenHash(ctx context.Context, tokenHash string) (Session, User, error) {
	row := p.pool.QueryRow(ctx, `
		SELECT s.id, s.token_hash, s.user_id, s.device_label, s.created_at, s.last_seen_at, s.expires_at, s.revoked,
			u.id, u.username, u.display_name, u.password_hash, u.role, u.disabled, u.created_at, u.updated_at
		FROM sessions s
		JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1`, tokenHash)
	var session Session
	var user User
	err := row.Scan(
		&session.ID, &session.TokenHash, &session.UserID, &session.DeviceLabel,
		&session.CreatedAt, &session.LastSeenAt, &session.ExpiresAt, &session.Revoked,
		&user.ID, &user.Username, &user.DisplayName, &user.PasswordHash, &user.Role, &user.Disabled,
		&user.CreatedAt, &user.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, User{}, errNotFound
	}
	if err != nil {
		return Session{}, User{}, err
	}
	if !tokenHashEqual(session.TokenHash, tokenHash) {
		return Session{}, User{}, errNotFound
	}
	session.CreatedAt = normTime(session.CreatedAt)
	session.LastSeenAt = normTime(session.LastSeenAt)
	session.ExpiresAt = normTime(session.ExpiresAt)
	user.CreatedAt = normTime(user.CreatedAt)
	user.UpdatedAt = normTime(user.UpdatedAt)
	return session, user, nil
}

func (p *PostgresStore) TouchSession(ctx context.Context, id string, lastSeen, expires time.Time) error {
	_, err := p.pool.Exec(ctx, `UPDATE sessions SET last_seen_at = $2, expires_at = $3 WHERE id = $1`, id, lastSeen, expires)
	return err
}

func (p *PostgresStore) RevokeSession(ctx context.Context, id string) error {
	_, err := p.pool.Exec(ctx, `UPDATE sessions SET revoked = TRUE WHERE id = $1`, id)
	return err
}

func (p *PostgresStore) RevokeUserSessions(ctx context.Context, userID string) error {
	_, err := p.pool.Exec(ctx, `UPDATE sessions SET revoked = TRUE WHERE user_id = $1`, userID)
	return err
}

func (p *PostgresStore) PushHistory(ctx context.Context, entries []HistoryEntry, actor *User) ([]HistoryPushResult, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	now := time.Now().UTC()
	results := make([]HistoryPushResult, 0, len(entries))
	for _, raw := range entries {
		in := normalizeHistory(raw)
		var existingRev int64
		err := tx.QueryRow(ctx, `SELECT sync_rev FROM item_history WHERE id = $1`, in.ID).Scan(&existingRev)
		if err == nil {
			results = append(results, HistoryPushResult{ID: in.ID, Status: "unchanged", SyncRev: existingRev})
			continue
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return nil, err
		}
		if actor != nil {
			in.UserID = stringPtr(actor.ID)
		} else {
			in.UserID = nil
		}
		var rev int64
		if err := tx.QueryRow(ctx, `SELECT nextval('item_history_sync_rev_seq')`).Scan(&rev); err != nil {
			return nil, err
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO item_history (id, item_id, user_id, action, at, received_at, changes, attributed_on_sync, sync_rev)
			VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
			ON CONFLICT (id) DO NOTHING`,
			in.ID, in.ItemID, in.UserID, in.Action, in.At, now, string(canonicalChanges(in.Changes)), in.AttributedOnSync, rev,
		)
		if err != nil {
			return nil, err
		}
		results = append(results, HistoryPushResult{ID: in.ID, Status: "accepted", SyncRev: rev})
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return results, nil
}

func (p *PostgresStore) PullHistory(ctx context.Context, since int64, limit int) (HistoryPage, error) {
	limit = clampLimit(limit)
	rows, err := p.pool.Query(ctx, `
		SELECT h.id, h.item_id, h.user_id, COALESCE(u.display_name, ''), h.action, h.at, h.received_at,
			h.changes::text, h.attributed_on_sync, h.sync_rev
		FROM item_history h
		LEFT JOIN users u ON u.id = h.user_id
		WHERE h.sync_rev > $1
		ORDER BY h.sync_rev ASC
		LIMIT $2`, since, limit+1)
	if err != nil {
		return HistoryPage{}, err
	}
	defer rows.Close()
	page := HistoryPage{Since: since, Cursor: since, History: []HistoryEntry{}}
	for rows.Next() {
		entry, err := scanHistory(rows)
		if err != nil {
			return HistoryPage{}, err
		}
		page.History = append(page.History, entry)
	}
	if err := rows.Err(); err != nil {
		return HistoryPage{}, err
	}
	if len(page.History) > limit {
		page.HasMore = true
		page.History = page.History[:limit]
	}
	if len(page.History) > 0 {
		page.Cursor = page.History[len(page.History)-1].SyncRev
	}
	return page, nil
}

const userSelect = `SELECT id, username, display_name, password_hash, role, disabled, created_at, updated_at FROM users`

func scanUser(row rowScanner) (User, error) {
	var user User
	err := row.Scan(&user.ID, &user.Username, &user.DisplayName, &user.PasswordHash, &user.Role, &user.Disabled, &user.CreatedAt, &user.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, errNotFound
	}
	if err != nil {
		return User{}, err
	}
	user.CreatedAt = normTime(user.CreatedAt)
	user.UpdatedAt = normTime(user.UpdatedAt)
	return user, nil
}

func scanHistory(row rowScanner) (HistoryEntry, error) {
	var e HistoryEntry
	var userID *string
	var changes *string
	err := row.Scan(&e.ID, &e.ItemID, &userID, &e.UserDisplayName, &e.Action, &e.At, &e.ReceivedAt, &changes, &e.AttributedOnSync, &e.SyncRev)
	if err != nil {
		return HistoryEntry{}, err
	}
	e.UserID = cloneStringPtr(userID)
	e.At = normTime(e.At)
	e.ReceivedAt = normTime(e.ReceivedAt)
	if changes != nil && *changes != "" {
		e.Changes = canonicalChanges(json.RawMessage(*changes))
	} else {
		e.Changes = json.RawMessage(`{}`)
	}
	return e, nil
}
