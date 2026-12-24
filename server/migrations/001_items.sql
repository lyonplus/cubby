-- Cubby inventory items. Field names match the IndexedDB records the PWA already
-- stores (camelCase in JSON, snake_case here). Idempotent: safe to run on every boot.
-- fields is the type-specific JSON object. Deletes are tombstones in deleted_at.

CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS items_sync_rev_seq AS BIGINT;

CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
    notes TEXT NOT NULL DEFAULT '',
    fields JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    deleted_at TIMESTAMPTZ,
    sync_rev BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS items_sync_rev_idx ON items (sync_rev);
CREATE INDEX IF NOT EXISTS items_updated_at_idx ON items (updated_at);
