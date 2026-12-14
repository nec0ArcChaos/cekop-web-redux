package roles

import (
	"testing"

	"ceritakopi/server/internal/auth"
)

func TestCovers(t *testing.T) {
	admin := auth.User{Permissions: []auth.Permission{"employees", "reservations"}}
	owner := auth.User{Owner: true, Permissions: []auth.Permission{"employees", "reservations", "prices"}}

	tests := map[string]struct {
		role  Role
		admin bool
	}{
		"no permissions":   {Role{}, true},
		"fewer":            {Role{Permissions: []auth.Permission{"reservations"}}, true},
		"the same":         {Role{Permissions: []auth.Permission{"reservations", "employees"}}, true},
		"another one":      {Role{Permissions: []auth.Permission{"reservations", "prices"}}, false},
		"the owner's role": {Role{Owner: true, Permissions: admin.Permissions}, false},
	}
	for name, tt := range tests {
		if got := covers(admin, tt.role); got != tt.admin {
			t.Errorf("%s: an admin covers it = %v", name, got)
		}
		if !covers(owner, tt.role) {
			t.Errorf("%s: an owner does not cover it", name)
		}
	}
}
