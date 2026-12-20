// The server behind the back office and the POS, and the gateway that the
// website sends reservations to.
//
//	server                       serve the API
//	server create-owner          make the first account
//	server reset-owner-password  for an owner who forgot it
//	server openapi <file>        write the description of the API
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/api"
	"ceritakopi/server/internal/gateway"
	"ceritakopi/server/internal/orders"
	"ceritakopi/server/internal/platform/config"
	"ceritakopi/server/internal/platform/database"
	"ceritakopi/server/internal/platform/httpserver"
	"ceritakopi/server/internal/reservations"
)

const shutdownTimeout = 10 * time.Second

func main() {
	envFile := flag.String("env", "", "file to read settings from during development")
	flag.Parse()

	if err := run(*envFile, flag.Args()); err != nil {
		slog.Error(err.Error())
		os.Exit(1)
	}
}

func run(envFile string, args []string) error {
	if len(args) == 0 {
		return serve(envFile)
	}
	switch args[0] {
	case "create-owner":
		return withDatabase(envFile, createOwner)
	case "reset-owner-password":
		return withDatabase(envFile, resetOwnerPassword)
	case "openapi":
		if len(args) != 2 {
			return errors.New("name the file to write the description to")
		}
		description, err := api.Description()
		if err != nil {
			return err
		}
		return os.WriteFile(args[1], description, 0o644)
	}
	return fmt.Errorf("unknown command %q", args[0])
}

func serve(envFile string) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg, err := config.Load(envFile)
	if err != nil {
		return err
	}
	db, err := openDatabase(ctx)
	if err != nil {
		return err
	}
	defer db.Close()

	backOffice, err := net.Listen("tcp", cfg.HTTPAddr)
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	website, err := net.Listen("tcp", cfg.GatewayAddr)
	if err != nil {
		backOffice.Close()
		return fmt.Errorf("listen for the website: %w", err)
	}
	slog.Info("server ready", "address", backOffice.Addr(), "gateway", website.Addr())
	go eraseRegularly(ctx, reservations.NewService(db), orders.NewService(db))

	servers := []struct {
		listener net.Listener
		server   *http.Server
	}{
		{backOffice, httpserver.New(db, api.Prefix, api.New(db).Adapter())},
		{website, gateway.New(db, cfg.GatewayOrigins)},
	}
	failed := make(chan error, len(servers))
	for _, s := range servers {
		go func() { failed <- s.server.Serve(s.listener) }()
	}

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}

	slog.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	var errs []error
	for _, s := range servers {
		errs = append(errs, s.server.Shutdown(shutdownCtx))
	}
	return errors.Join(errs...)
}

// eraseRegularly removes personal data that is no longer needed. It does so every
// hour, until the server stops.
func eraseRegularly(ctx context.Context, services ...interface{ Erase(context.Context) error }) {
	for {
		for _, service := range services {
			if err := service.Erase(ctx); err != nil && ctx.Err() == nil {
				slog.Error("erase old personal data", "error", err)
			}
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(time.Hour):
		}
	}
}

// withDatabase runs a command that needs the database but not the server.
func withDatabase(envFile string, command func(context.Context, *pgxpool.Pool) error) error {
	if _, err := config.Load(envFile); err != nil {
		return err
	}
	ctx := context.Background()
	db, err := openDatabase(ctx)
	if err != nil {
		return err
	}
	defer db.Close()
	return command(ctx, db)
}

func openDatabase(ctx context.Context) (*pgxpool.Pool, error) {
	db, err := database.Open(ctx)
	if err != nil {
		return nil, err
	}
	if err := database.Migrate(ctx, db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}
