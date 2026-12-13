package employees_test

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/employees"
)

const ownPassword = "es kopi pandan wangi"

// office is the API as Dika, the owner, uses it.
type office struct {
	apitest.App
	t     *testing.T
	owner apitest.Device
	roles map[string]int64
}

func open(t *testing.T) office {
	t.Helper()
	app := apitest.Start(t)
	o := office{App: app, t: t, owner: app.LoggedIn(apitest.Username, apitest.Password), roles: map[string]int64{}}
	for _, role := range apitest.Read[[]employees.Role](t, o.owner.Send(http.MethodGet, "/roles", nil)) {
		o.roles[role.Name] = role.ID
	}
	return o
}

func (o office) add(name, username, role string) apitest.Response {
	o.t.Helper()
	return o.owner.Send(http.MethodPost, "/employees", input(name, username, o.roles[role]))
}

func input(name, username string, roleID int64) map[string]any {
	return map[string]any{"name": name, "username": username, "roleId": roleID}
}

// addSari returns Sari's id and phone. Sari has chosen a password already, and
// is logged in.
func (o office) addSari() (int64, apitest.Device) {
	o.t.Helper()
	login := apitest.Read[employees.TemporaryLogin](o.t, o.add("Sari", "sari", "Bartender"))
	phone := o.LoggedIn("sari", login.Password)
	apitest.Expect(o.t, choosePassword(phone, ownPassword), http.StatusNoContent, "")
	return o.find("sari").ID, phone
}

func choosePassword(device apitest.Device, password string) apitest.Response {
	return device.Send(http.MethodPut, "/me/password", map[string]string{"newPassword": password})
}

func (o office) find(username string) employees.Employee {
	o.t.Helper()
	all := apitest.Read[[]employees.Employee](o.t, o.owner.Send(http.MethodGet, "/employees", nil))
	i := slices.IndexFunc(all, func(employee employees.Employee) bool { return employee.Username == username })
	if i < 0 {
		o.t.Fatalf("%s is not in the list: %v", username, all)
	}
	return all[i]
}

func path(id int64, rest string) string { return fmt.Sprintf("/employees/%d%s", id, rest) }

func TestAddEmployee(t *testing.T) {
	t.Parallel()
	office := open(t)

	answer := office.add(" Sari Dewi ", " Sari", "Bartender")
	apitest.Expect(t, answer, http.StatusCreated, `"name":"Sari Dewi","username":"sari"`)
	sari := office.find("sari")
	want := employees.Employee{
		ID:                sari.ID,
		Name:              "Sari Dewi",
		Username:          "sari",
		Role:              employees.Role{ID: office.roles["Bartender"], Name: "Bartender"},
		Active:            true,
		PasswordTemporary: true,
	}
	if sari != want {
		t.Errorf("got %+v, want %+v", sari, want)
	}

	// The temporary password is only good for choosing another one.
	temporary := apitest.Read[employees.TemporaryLogin](t, answer).Password
	phone := office.LoggedIn("sari", temporary)
	phone.ExpectMe(http.StatusOK, `"passwordTemporary":true,"permissions":[]`)
	apitest.Expect(t, choosePassword(phone, temporary), http.StatusUnprocessableEntity, `"name":"newPassword"`)
	apitest.Expect(t, choosePassword(phone, ownPassword), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusOK, `"passwordTemporary":false`)

	if office.find("sari").PasswordTemporary {
		t.Error("the list does not show that Sari has chosen a password")
	}
	apitest.Expect(t, office.Device().LogIn("sari", temporary), http.StatusUnauthorized, "salah")
	apitest.Expect(t, office.Device().LogIn("sari", ownPassword), http.StatusOK, "Sari Dewi")
}

func TestMistakesArePointedOut(t *testing.T) {
	t.Parallel()
	office := open(t)
	sari, _ := office.addSari()
	cashier := office.roles["Kasir"]

	tests := map[string]struct {
		input map[string]any
		field string
	}{
		"no name":                {input("  ", "budi", cashier), "name"},
		"username with a space":  {input("Budi", "budi hartono", cashier), "username"},
		"username too short":     {input("Budi", "bu", cashier), "username"},
		"username already taken": {input("Dika Kedua", "DIKA", cashier), "username"},
		"unknown role":           {input("Budi", "budi", 999), "roleId"},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			want := fmt.Sprintf(`"name":%q`, tt.field)
			apitest.Expect(t, office.owner.Send(http.MethodPost, "/employees", tt.input), http.StatusUnprocessableEntity, want)
			apitest.Expect(t, office.owner.Send(http.MethodPut, path(sari, ""), tt.input), http.StatusUnprocessableEntity, want)
		})
	}
}

func TestEditEmployee(t *testing.T) {
	t.Parallel()
	office := open(t)
	id, phone := office.addSari()

	edit := input("Sari Dewi", "sari.dewi", office.roles["Pemilik"])
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(id, ""), edit), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusOK, `"name":"Sari Dewi","username":"sari.dewi","role":"Pemilik","passwordTemporary":false,"permissions":["employees"]`)

	apitest.Expect(t, office.owner.Send(http.MethodPut, path(999, ""), edit), http.StatusNotFound, "tidak ditemukan")
}

func TestSwitchEmployeeOffAndOn(t *testing.T) {
	t.Parallel()
	office := open(t)
	id, phone := office.addSari()
	setActive := func(id int64, active bool) apitest.Response {
		return office.owner.Send(http.MethodPut, path(id, "/active"), map[string]bool{"active": active})
	}

	apitest.Expect(t, setActive(id, false), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusUnauthorized, "")
	apitest.Expect(t, phone.LogIn("sari", ownPassword), http.StatusUnauthorized, "salah")

	apitest.Expect(t, setActive(id, true), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusUnauthorized, "") // the old session does not come back
	apitest.Expect(t, phone.LogIn("sari", ownPassword), http.StatusOK, "Sari")

	apitest.Expect(t, setActive(999, false), http.StatusNotFound, "tidak ditemukan")
}

func TestResetPassword(t *testing.T) {
	t.Parallel()
	office := open(t)
	id, phone := office.addSari()

	// Sari forgot the password, and has to wait after trying too often.
	tablet := office.Device()
	for range 5 {
		tablet.LogIn("sari", "lupa lupa ingat")
	}
	apitest.Expect(t, tablet.LogIn("sari", ownPassword), http.StatusTooManyRequests, "")

	answer := office.owner.Send(http.MethodPost, path(id, "/temporary-password"), nil)
	apitest.Expect(t, answer, http.StatusOK, `"name":"Sari","username":"sari"`)
	phone.ExpectMe(http.StatusUnauthorized, "")
	apitest.Expect(t, tablet.LogIn("sari", ownPassword), http.StatusUnauthorized, "salah")
	temporary := apitest.Read[employees.TemporaryLogin](t, answer).Password
	apitest.Expect(t, tablet.LogIn("sari", temporary), http.StatusOK, `"passwordTemporary":true`)

	apitest.Expect(t, office.owner.Send(http.MethodPost, path(999, "/temporary-password"), nil), http.StatusNotFound, "tidak ditemukan")
}

func TestOwnAccountIsProtected(t *testing.T) {
	t.Parallel()
	office := open(t)
	dika := office.find(apitest.Username)

	off := map[string]bool{"active": false}
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(dika.ID, "/active"), off), http.StatusConflict, "akunmu sendiri")
	apitest.Expect(t, office.owner.Send(http.MethodPost, path(dika.ID, "/temporary-password"), nil), http.StatusConflict, "halaman Akun")
	demote := input("Dika", apitest.Username, office.roles["Kasir"])
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(dika.ID, ""), demote), http.StatusUnprocessableEntity, `"name":"roleId"`)

	rename := input("Dika Pratama", "dika.p", dika.Role.ID)
	apitest.Expect(t, office.owner.Send(http.MethodPut, path(dika.ID, ""), rename), http.StatusNoContent, "")
	office.owner.ExpectMe(http.StatusOK, `"name":"Dika Pratama","username":"dika.p"`)
}

func TestChangesAreLogged(t *testing.T) {
	t.Parallel()
	office := open(t)
	id, _ := office.addSari()
	edit := input("Sari", "sari", office.roles["Kasir"])
	for _, change := range []struct {
		method, path string
		body         any
	}{
		{http.MethodPut, path(id, ""), edit},
		{http.MethodPut, path(id, ""), edit}, // changes nothing
		{http.MethodPost, path(id, "/temporary-password"), nil},
		{http.MethodPut, path(id, "/active"), map[string]bool{"active": false}},
		{http.MethodPut, path(id, "/active"), map[string]bool{"active": false}}, // changes nothing
		{http.MethodPut, path(id, "/active"), map[string]bool{"active": true}},
	} {
		if answer := office.owner.Send(change.method, change.path, change.body); answer.Status >= http.StatusBadRequest {
			t.Fatalf("%s %s = %d %s", change.method, change.path, answer.Status, answer.Body)
		}
	}
	// A change that is refused leaves nothing behind.
	apitest.Expect(t, office.add("Sari Lain", "sari", "Kasir"), http.StatusUnprocessableEntity, "sudah dipakai")

	rows, err := office.DB.Query(t.Context(), `
		SELECT action, details FROM change_log
		JOIN employees ON employees.id = change_log.employee_id AND employees.username = 'dika'
		WHERE subject_id = $1 ORDER BY change_log.id`, id)
	if err != nil {
		t.Fatal(err)
	}
	got, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (string, error) {
		var action string
		var details map[string]any
		if err := row.Scan(&action, &details); err != nil {
			return "", err
		}
		text, err := json.Marshal(details)
		return action + " " + string(text), err
	})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{
		`employee.added {"name":"Sari","role":"Bartender","username":"sari"}`,
		`employee.edited {"changes":{"role":{"from":"Bartender","to":"Kasir"}},"name":"Sari"}`,
		`employee.password_reset {"name":"Sari"}`,
		`employee.switched_off {"name":"Sari"}`,
		`employee.switched_on {"name":"Sari"}`,
	}
	if !slices.Equal(got, want) {
		t.Errorf("log:\n%q\nwant:\n%q", got, want)
	}
}
