-- Soft-delete users by disabling them. Keep the row so item and history
-- attribution still resolve. Usernames of deleted accounts can be reused.
-- Apply() re-runs every migration on boot, so 002 no longer recreates the old
-- full unique index; this file drops that index if an older database still has it.

DROP INDEX IF EXISTS users_username_lower_idx;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_active_lower_idx ON users (lower(username)) WHERE disabled = FALSE;
