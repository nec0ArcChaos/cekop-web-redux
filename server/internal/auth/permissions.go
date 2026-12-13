package auth

import "github.com/danielgtaylor/huma/v2"

// Permission is something that not every employee may do.
type Permission string

const ManageEmployees Permission = "employees"

// permissions holds all of them. The owner has every one.
var permissions = []Permission{ManageEmployees}

// Schema makes the names known to the apps.
func (Permission) Schema(huma.Registry) *huma.Schema {
	schema := &huma.Schema{Type: huma.TypeString}
	for _, permission := range permissions {
		schema.Enum = append(schema.Enum, string(permission))
	}
	return schema
}
