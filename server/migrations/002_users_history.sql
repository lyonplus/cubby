-- Additive upgrade for an existing Cubby database. Safe to run on every boot.
-- Existing items keep created_by / updated_by NULL (shown as Unknown).

ALTER TABLE items ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE items ADD COLUMN IF NOT EXISTS updated_by TEXT;

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    disabled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT users_role_check CHECK (role IN ('admin', 'member'))
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_active_lower_idx ON users (lower(username)) WHERE disabled = FALSE;

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL,
    user_id TEXT NOT NULL,
    device_label TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_idx ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);

CREATE SEQUENCE IF NOT EXISTS item_history_sync_rev_seq AS BIGINT;

CREATE TABLE IF NOT EXISTS item_history (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    user_id TEXT,
    action TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL,
    changes JSONB NOT NULL DEFAULT '{}'::jsonb,
    attributed_on_sync BOOLEAN NOT NULL DEFAULT FALSE,
    sync_rev BIGINT NOT NULL,
    CONSTRAINT item_history_action_check CHECK (action IN ('create', 'update', 'delete', 'restore'))
);

CREATE INDEX IF NOT EXISTS item_history_item_at_idx ON item_history (item_id, at);
CREATE INDEX IF NOT EXISTS item_history_sync_rev_idx ON item_history (sync_rev);
