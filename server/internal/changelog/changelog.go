// Package changelog records who changed what.
package changelog

import (
	"context"
	"encoding/json"

	"ceritakopi/server/internal/dbgen"
)

type Entry struct {
	EmployeeID int64  // who made the change
	Action     string // such as "employee.added"
	SubjectID  int64  // what was changed
	Details    any    // saved as JSON, so it can differ for each action
}

// Change is a value before and after.
type Change struct {
	From any `json:"from"`
	To   any `json:"to"`
}

// Add saves an entry. Its queries have to belong to the transaction that makes
// the change, so that neither is saved without the other.
func Add(ctx context.Context, queries *dbgen.Queries, entry Entry) error {
	details, err := json.Marshal(entry.Details)
	if err != nil {
		return err
	}
	return queries.AddChange(ctx, dbgen.AddChangeParams{
		EmployeeID: entry.EmployeeID,
		Action:     entry.Action,
		SubjectID:  entry.SubjectID,
		Details:    details,
	})
}
