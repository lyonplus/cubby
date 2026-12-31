package main

import (
	"io/fs"
	"strings"
	"testing"
)

func TestMigrationSQLIsIdempotentAndComplete(t *testing.T) {
	names, err := fs.Glob(migrationFS, "migrations/*.sql")
	if err != nil {
		t.Fatal(err)
	}
	if len(names) != 3 || names[0] != "migrations/001_items.sql" || names[1] != "migrations/002_users_history.sql" || names[2] != "migrations/003_user_delete.sql" {
		t.Fatalf("migrations: %v", names)
	}
	var sql strings.Builder
	for _, name := range names {
		body, err := migrationFS.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		sql.Write(body)
		sql.WriteByte('\n')
		upper := strings.ToUpper(string(body))
		if strings.Contains(upper, "DROP TABLE") || strings.Contains(upper, "DROP COLUMN") {
			t.Fatal("migration must not drop tables or columns")
		}
		stmts := splitSQL(string(body))
		if len(stmts) < 2 {
			t.Fatalf("%s: expected several statements, got %d", name, len(stmts))
		}
		for _, stmt := range stmts {
			u := strings.ToUpper(strings.TrimSpace(stmt))
			switch {
			case strings.HasPrefix(u, "CREATE TABLE"), strings.HasPrefix(u, "CREATE SEQUENCE"), strings.HasPrefix(u, "CREATE INDEX"), strings.HasPrefix(u, "CREATE UNIQUE INDEX"):
				if !strings.Contains(u, "IF NOT EXISTS") {
					t.Fatalf("not idempotent:\n%s", stmt)
				}
			case strings.HasPrefix(u, "ALTER TABLE") && strings.Contains(u, "ADD COLUMN IF NOT EXISTS"):
			case strings.HasPrefix(u, "DROP INDEX IF EXISTS"):
			default:
				t.Fatalf("unexpected statement:\n%s", stmt)
			}
		}
	}
	all := sql.String()
	for _, col := range []string{
		"id", "type", "name", "location", "quantity", "notes", "fields",
		"created_at", "updated_at", "deleted_at", "sync_rev",
		"created_by", "updated_by", "users", "sessions", "item_history",
		"password_hash", "token_hash", "display_name",
	} {
		if !strings.Contains(all, col) {
			t.Fatalf("schema missing %s", col)
		}
	}
	if !strings.Contains(all, "items_sync_rev_idx") || !strings.Contains(all, "schema_migrations") {
		t.Fatal("missing sync cursor index or migration table")
	}
	if !strings.Contains(all, "item_history_item_at_idx") {
		t.Fatal("missing history index on (item_id, at)")
	}
	if !strings.Contains(all, "users_username_active_lower_idx") {
		t.Fatal("missing active-username unique index")
	}
	if !strings.Contains(strings.ToUpper(all), "JSONB") {
		t.Fatal("fields should be JSONB")
	}
}

func TestSplitSQLIgnoresCommentSemicolons(t *testing.T) {
	got := splitSQL("-- keep; this comment\nCREATE TABLE IF NOT EXISTS t (id TEXT);\n")
	if len(got) != 1 || !strings.Contains(got[0], "CREATE TABLE") {
		t.Fatalf("%#v", got)
	}
}
