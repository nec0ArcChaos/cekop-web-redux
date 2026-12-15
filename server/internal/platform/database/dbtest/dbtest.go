// Package dbtest gives each test a database of its own.
package dbtest

import (
	"context"
	"crypto/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"

	"ceritakopi/server/internal/platform/database"
)

// New creates an empty database with all tables, next to the one in .env, and
// removes it after the test. With "go test -short" the test is skipped.
func New(t *testing.T) *pgxpool.Pool {
	t.Helper()
	if testing.Short() {
		t.Skip("needs PostgreSQL")
	}
	loadSettings(t)

	// t.Context() is already cancelled when the cleanup runs.
	ctx := context.Background()
	admin, err := pgx.Connect(ctx, "")
	if err != nil {
		t.Fatalf("cannot reach PostgreSQL, start it with pnpm db:start: %v", err)
	}
	t.Cleanup(func() { admin.Close(ctx) })

	name := "test_" + strings.ToLower(rand.Text())
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := admin.Exec(ctx, "DROP DATABASE "+name+" WITH (FORCE)"); err != nil {
			t.Errorf("remove test database: %v", err)
		}
	})

	// With room for tests that send many requests at once.
	pool, err := pgxpool.New(ctx, "dbname="+name+" pool_max_conns=30")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)

	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

// loadSettings reads the project's .env, which is in one of the folders above
// the package being tested.
func loadSettings(t *testing.T) {
	t.Helper()
	folder, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for {
		file := filepath.Join(folder, ".env")
		if _, err := os.Stat(file); err == nil {
			if err := godotenv.Load(file); err != nil {
				t.Fatal(err)
			}
			return
		}
		parent := filepath.Dir(folder)
		if parent == folder {
			return
		}
		folder = parent
	}
}
