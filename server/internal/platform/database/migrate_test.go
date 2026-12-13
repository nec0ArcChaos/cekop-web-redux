package database_test

import (
	"testing"

	"ceritakopi/server/internal/platform/database"
	"ceritakopi/server/internal/platform/database/dbtest"
)

func TestMigrateTwice(t *testing.T) {
	t.Parallel()
	db := dbtest.New(t) // has run Migrate already
	if err := database.Migrate(t.Context(), db); err != nil {
		t.Fatal(err)
	}
}
