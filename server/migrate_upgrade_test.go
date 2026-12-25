package main

import (
	"context"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPostgresMigrationOnExistingItems(t *testing.T) {
	if pgDSN == "" {
		t.Skip("postgres binaries not installed; SQL shape tests still run")
	}
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, pgDSN)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	dbName := "cubby_upgrade"
	if _, err := admin.Exec(ctx, `DROP DATABASE IF EXISTS `+dbName); err != nil {
		t.Fatal(err)
	}
	if _, err := admin.Exec(ctx, `CREATE DATABASE `+dbName); err != nil {
		t.Fatal(err)
	}
	cfg, err := pgxpool.ParseConfig(pgDSN)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.Database = dbName
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()

	body, err := migrationFS.ReadFile("migrations/001_items.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, stmt := range splitSQL(string(body)) {
		if _, err := pool.Exec(ctx, stmt); err != nil {
			t.Fatalf("001: %v\n%s", err, stmt)
		}
	}
	when := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	if _, err := pool.Exec(ctx, `
		INSERT INTO items (id, type, name, location, quantity, notes, fields, created_at, updated_at, deleted_at, sync_rev)
		VALUES ('legacy', 'clothes', 'Old coat', 'Attic', 1, '', '{}'::jsonb, $1, $1, NULL, 1)`, when); err != nil {
		t.Fatal(err)
	}

	if err := Apply(ctx, pool); err != nil {
		t.Fatalf("upgrade apply: %v", err)
	}
	if err := Apply(ctx, pool); err != nil {
		t.Fatalf("second upgrade apply: %v", err)
	}

	var name string
	var createdBy, updatedBy *string
	if err := pool.QueryRow(ctx, `SELECT name, created_by, updated_by FROM items WHERE id = 'legacy'`).Scan(&name, &createdBy, &updatedBy); err != nil {
		t.Fatal(err)
	}
	if name != "Old coat" {
		t.Fatalf("legacy row lost: %s", name)
	}
	if createdBy != nil || updatedBy != nil {
		t.Fatalf("legacy attribution should stay null: %v %v", createdBy, updatedBy)
	}
	var users int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM users`).Scan(&users); err != nil {
		t.Fatal(err)
	}
	page, err := NewPostgresStore(pool).Pull(ctx, 0, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(page.Items) != 1 || page.Items[0].ID != "legacy" || page.Items[0].CreatedBy != nil {
		t.Fatalf("pull after upgrade %#v", page.Items)
	}
}
