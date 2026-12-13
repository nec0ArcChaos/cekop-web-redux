// Package changelog records who changed what.
package changelog

import (
	"context"
	"encoding/json"
	"maps"
	"reflect"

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

// Changed leaves out the fields that kept their value, so it is empty if an edit
// changed nothing.
func Changed(fields map[string]Change) map[string]Change {
	maps.DeleteFunc(fields, func(_ string, field Change) bool { return reflect.DeepEqual(field.From, field.To) })
	return fields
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
