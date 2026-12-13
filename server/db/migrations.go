// Package db holds the database's tables, as migrations, and its queries.
package db

import "embed"

// Migrations holds one file per change to the tables, applied in order.
//
//go:embed migrations/*.sql
var Migrations embed.FS
