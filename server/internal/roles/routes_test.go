package roles_test

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/roles"
)

// office is the API as Dika, the owner, uses it.
type office struct {
	apitest.App
	t     *testing.T
	owner apitest.Device
}

func open(t *testing.T) office {
	t.Helper()
	app := apitest.Start(t)
	// Roles that the café added itself.
	app.Exec("INSERT INTO roles (name, permissions) VALUES ('Bartender', '{reservations}'), ('Kasir', '{sales}')")
	return office{App: app, t: t, owner: app.LoggedIn(apitest.Username, apitest.Password)}
}

func list(t *testing.T, device apitest.Device) []roles.Role {
	t.Helper()
	return apitest.Read[[]roles.Role](t, device.Send(http.MethodGet, "/roles", nil))
}

func (o office) find(name string) roles.Role {
	o.t.Helper()
	all := list(o.t, o.owner)
	i := slices.IndexFunc(all, func(role roles.Role) bool { return role.Name == name })
	if i < 0 {
		o.t.Fatalf("%s is not in the list: %v", name, all)
	}
	return all[i]
}

func input(name string, permissions ...string) map[string]any {
	return map[string]any{"name": name, "permissions": append([]string{}, permissions...)}
}

func path(role roles.Role) string { return fmt.Sprintf("/roles/%d", role.ID) }

func TestAddRole(t *testing.T) {
	t.Parallel()
	office := open(t)

	added := input(" Kepala Bar ", "employees", "employees")
	apitest.Expect(t, office.owner.Send(http.MethodPost, "/roles", added), http.StatusNoContent, "")
	office.AddEmployee("Sari", "Kepala Bar").ExpectMe(http.StatusOK, `"owner":false,"permissions":["employees"]`)

	got := office.find("Kepala Bar")
	want := roles.Role{
		ID:            got.ID,
		Name:          "Kepala Bar",
		Permissions:   []auth.Permission{auth.ManageEmployees},
		EmployeeCount: 1,
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

func TestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	office := open(t)
	bartender := office.find("Bartender")

	tests := map[string]struct {
		input map[string]any
		field string
	}{
		"no name":            {input("  "), "name"},
		"name already taken": {input("Kasir"), "name"},
		"unknown permission": {input("Magang", "roles"), "permissions[0]"},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			want := fmt.Sprintf(`"name":%q`, tt.field)
			apitest.Expect(t, office.owner.Send(http.MethodPost, "/roles", tt.input), http.StatusUnprocessableEntity, want)
			apitest.Expect(t, office.owner.Send(http.MethodPut, path(bartender), tt.input), http.StatusUnprocessableEntity, want)
		})
	}
}

func TestEditWorksAtOnce(t *testing.T) {
	t.Parallel()
	office := open(t)
	office.Exec("INSERT INTO roles (name) VALUES ('Magang')")
	phone := office.AddEmployee("Sari", "Magang")
	trainee := office.find("Magang")
	phone.ExpectMe(http.StatusOK, `"permissions":[]`)

	edit := input("Asisten", "employees")
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(trainee), edit), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusOK, `"role":"Asisten","passwordTemporary":false,"owner":false,"permissions":["employees"]`)
	apitest.Expect(t, phone.Send(http.MethodGet, "/employees", nil), http.StatusOK, "Sari")

	apitest.Expect(t, office.owner.Send(http.MethodPut, path(trainee), input("Asisten")), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusOK, `"permissions":[]`)
	apitest.Expect(t, phone.Send(http.MethodGet, "/employees", nil), http.StatusForbidden, "tidak punya akses")
}

func TestDeleteRole(t *testing.T) {
	t.Parallel()
	office := open(t)
	office.AddEmployee("Sari", "Bartender")
	bartender, cashier := office.find("Bartender"), office.find("Kasir")

	apitest.Expect(t, office.owner.Send(http.MethodDelete, path(bartender), nil), http.StatusConflict, "Masih ada karyawan")
	apitest.Expect(t, office.owner.Send(http.MethodDelete, path(cashier), nil), http.StatusNoContent, "")
	var left []string
	for _, role := range list(t, office.owner) {
		left = append(left, role.Name)
	}
	if want := []string{"Pemilik", "Admin", "Bartender"}; !slices.Equal(left, want) {
		t.Errorf("left = %q, want %q", left, want)
	}

	apitest.Expect(t, office.owner.Send(http.MethodDelete, path(cashier), nil), http.StatusNotFound, "tidak ditemukan")
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(cashier), input("Kasir")), http.StatusNotFound, "tidak ditemukan")
}

func TestOwnerRoleStaysAsItIs(t *testing.T) {
	t.Parallel()
	office := open(t)
	owner := office.find("Pemilik")

	apitest.Expect(t, office.owner.Send(http.MethodPut, path(owner), input("Bos")), http.StatusConflict, "Peran pemilik")
	apitest.Expect(t, office.owner.Send(http.MethodDelete, path(owner), nil), http.StatusConflict, "Peran pemilik")
	office.owner.ExpectMe(http.StatusOK, `"role":"Pemilik","passwordTemporary":false,"owner":true`)
}

// Not even a role with every permission comes close to being an owner.
func TestOnlyOwnersManageRoles(t *testing.T) {
	t.Parallel()
	office := open(t)
	all := map[string]any{"name": "Admin", "permissions": office.find("Pemilik").Permissions}
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(office.find("Admin")), all), http.StatusNoContent, "")
	admin := office.AddEmployee("Rina", "Admin")
	cashier := office.find("Kasir")

	apitest.Expect(t, admin.Send(http.MethodPost, "/roles", input("Bos")), http.StatusForbidden, "tidak punya akses")
	apitest.Expect(t, admin.Send(http.MethodPut, path(cashier), input("Bos")), http.StatusForbidden, "tidak punya akses")
	apitest.Expect(t, admin.Send(http.MethodDelete, path(cashier), nil), http.StatusForbidden, "tidak punya akses")

	offered := list(t, admin)
	if len(offered) != 3 || slices.ContainsFunc(offered, func(role roles.Role) bool { return role.Owner }) {
		t.Errorf("an admin can give employees the roles %+v", offered)
	}
}

func TestChangesAreLogged(t *testing.T) {
	t.Parallel()
	office := open(t)
	// A later migration may have added permissions in any order.
	office.Exec("UPDATE roles SET permissions = '{reservations,employees}' WHERE name = 'Kasir'")
	cashier := office.find("Kasir")
	edit := input("Kasir Pagi", "employees")
	for _, change := range []struct {
		method string
		body   any
	}{
		{http.MethodPut, edit},
		{http.MethodPut, edit}, // changes nothing
		{http.MethodDelete, nil},
	} {
		apitest.Expect(t, office.owner.Send(change.method, path(cashier), change.body), http.StatusNoContent, "")
	}

	apitest.Expect(t, office.owner.Send(http.MethodPost, "/roles", input("Magang")), http.StatusNoContent, "")
	// A change that is refused leaves nothing behind.
	apitest.Expect(t, office.owner.Send(http.MethodPost, "/roles", input("Magang")), http.StatusUnprocessableEntity, "sudah dipakai")

	want := []string{
		`dika role.edited {"name": "Kasir Pagi", "changes": {"name": {"to": "Kasir Pagi", "from": "Kasir"}, "permissions": {"to": ["employees"], "from": ["employees", "reservations"]}}}`,
		`dika role.deleted {"name": "Kasir Pagi", "permissions": ["employees"]}`,
		`dika role.added {"name": "Magang", "permissions": []}`,
	}
	got := append(office.ChangeLog("role", cashier.ID), office.ChangeLog("role", office.find("Magang").ID)...)
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%q\nwant:\n%q", got, want)
	}
}
