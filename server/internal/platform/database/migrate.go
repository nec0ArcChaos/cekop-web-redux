package database

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"

	"ceritakopi/server/db"
)

const (
	waitTimeout = 30 * time.Second
	startingUp  = "57P03" // PostgreSQL's error code while it starts
)

// Migrate waits for PostgreSQL and then applies the migrations that this
// database does not have yet.
func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	if err := waitReady(ctx, pool); err != nil {
		return fmt.Errorf("connect to the database: %w", err)
	}

	files, err := fs.Sub(db.Migrations, "migrations")
	if err != nil {
		return err
	}
	// The server and a command can start at the same moment.
	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return err
	}

	conn := stdlib.OpenDBFromPool(pool)
	defer conn.Close()

	migrations, err := goose.NewProvider(goose.DialectPostgres, conn, files, goose.WithSessionLocker(locker))
	if err != nil {
		return fmt.Errorf("read migrations: %w", err)
	}
	applied, err := migrations.Up(ctx)
	if err != nil {
		return fmt.Errorf("update tables: %w", err)
	}
	for _, migration := range applied {
		slog.Info("tables updated", "migration", migration.Source.Path)
	}
	return nil
}

// waitReady makes it possible to start the server and the database together.
func waitReady(ctx context.Context, pool *pgxpool.Pool) error {
	ctx, cancel := context.WithTimeout(ctx, waitTimeout)
	defer cancel()

	for attempt := 0; ; attempt++ {
		err := pool.Ping(ctx)
		if err == nil {
			return nil
		}
		// PostgreSQL answered, so waiting does not help. The password may be
		// wrong, for example.
		if answer, ok := errors.AsType[*pgconn.PgError](err); ok && answer.Code != startingUp {
			return err
		}
		if attempt == 0 {
			slog.Info("waiting for the database")
		}

		select {
		case <-ctx.Done():
			return err
		case <-time.After(time.Second):
		}
	}
}
