// Package api puts the routes of all features together.
package api

import (
	"encoding/json"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/employees"
	"ceritakopi/server/internal/expenses"
	"ceritakopi/server/internal/finance"
	"ceritakopi/server/internal/products"
	"ceritakopi/server/internal/reservations"
	"ceritakopi/server/internal/roles"
	"ceritakopi/server/internal/sales"
	"ceritakopi/server/internal/stock"
)

// Prefix is where the API starts in the address.
const Prefix = "/api"

func init() {
	// A list without anything in it is empty, never null.
	huma.DefaultArrayNullable = false
}

// New returns the API for the back office.
func New(db *pgxpool.Pool) huma.API {
	config := huma.DefaultConfig("Cerita Kopi", "1.0.0")
	// "pnpm generate" writes the description to a file instead.
	config.OpenAPIPath = ""
	config.DocsPath = ""
	config.SchemasPath = ""
	config.CreateHooks = nil

	api := humago.NewWithPrefix(http.NewServeMux(), Prefix, config)

	accounts := auth.NewService(db)
	api.UseMiddleware(accounts.CheckAccess(api))
	accounts.Register(api)
	employees.NewService(db, accounts).Register(api)
	roles.NewService(db).Register(api)
	reservations.NewService(db).Register(api)
	products.NewService(db).Register(api)
	sales.NewService(db).Register(api)
	expenses.NewService(db).Register(api)
	finance.NewService(db).Register(api)
	stock.NewService(db).Register(api)

	return api
}

// Description returns the OpenAPI description, which the code in packages/api
// is generated from.
func Description() ([]byte, error) {
	description, err := json.MarshalIndent(New(nil).OpenAPI(), "", "  ")
	return append(description, '\n'), err
}
