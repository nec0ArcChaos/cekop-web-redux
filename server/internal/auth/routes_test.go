package auth_test

import (
	"net/http"
	"strings"
	"testing"

	"ceritakopi/server/internal/api/apitest"
	"ceritakopi/server/internal/auth"
)

const nextPassword = "es kopi pandan wangi"

func changePassword(device apitest.Device, current, next string) apitest.Response {
	return device.Send(http.MethodPut, "/me/password", map[string]string{"currentPassword": current, "newPassword": next})
}

func TestLogInAndOut(t *testing.T) {
	t.Parallel()
	phone := apitest.Start(t).Device()
	phone.ExpectMe(http.StatusUnauthorized, "")

	// Phones like to add a capital letter or a space.
	answer := phone.LogIn(" Dika ", apitest.Password)
	apitest.Expect(t, answer, http.StatusOK, `"role":"Pemilik"`)
	cookie := answer.Header.Get("Set-Cookie")
	for _, part := range []string{"HttpOnly", "SameSite=Strict", "Path=/api"} {
		if !strings.Contains(cookie, part) {
			t.Errorf("cookie has no %s", part)
		}
	}
	phone.ExpectMe(http.StatusOK, `"owner":true,"permissions":["employees"`)

	apitest.Expect(t, phone.Send(http.MethodPost, "/logout", nil), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusUnauthorized, "")
}

func TestLogInRefusesWithTheSameMessage(t *testing.T) {
	t.Parallel()
	app := apitest.Start(t)
	app.Exec(`INSERT INTO employees (name, username, password_hash, role_id, active)
		SELECT 'Sari', 'sari', password_hash, role_id, false FROM employees WHERE username = 'dika'`)

	tests := map[string][2]string{
		"wrong password":   {apitest.Username, "kopi susu gula batu"},
		"unknown username": {"nobody", apitest.Password},
		"switched off":     {"sari", apitest.Password},
	}
	for name, login := range tests {
		t.Run(name, func(t *testing.T) {
			apitest.Expect(t, app.Device().LogIn(login[0], login[1]), http.StatusUnauthorized, "Username atau password salah.")
		})
	}
}

func TestLogInSlowsDownAfterWrongPasswords(t *testing.T) {
	t.Parallel()
	phone := apitest.Start(t).Device()
	for range 5 {
		apitest.Expect(t, phone.LogIn(apitest.Username, "wrong"), http.StatusUnauthorized, "salah")
	}
	apitest.Expect(t, phone.LogIn(apitest.Username, apitest.Password), http.StatusTooManyRequests, "Coba lagi dalam 30 detik.")
}

func TestSessionIsExtendedWhileInUse(t *testing.T) {
	t.Parallel()
	app := apitest.Start(t)
	phone := app.LoggedIn(apitest.Username, apitest.Password)

	extended := func() (extended bool) {
		t.Helper()
		err := app.DB.QueryRow(t.Context(), "SELECT expires_at > now() + interval '11 hours' FROM sessions").Scan(&extended)
		if err != nil {
			t.Fatal(err)
		}
		return extended
	}

	app.Exec("UPDATE sessions SET expires_at = now() + interval '1 hour'")
	phone.Unattended().ExpectMe(http.StatusOK, "")
	if extended() {
		t.Error("the session was extended by a page that nobody looks at")
	}
	phone.ExpectMe(http.StatusOK, "")
	if !extended() {
		t.Error("the session was not extended")
	}

	app.Exec("UPDATE sessions SET expires_at = now() - interval '1 second'")
	phone.ExpectMe(http.StatusUnauthorized, "")
}

func TestChangePassword(t *testing.T) {
	t.Parallel()
	app := apitest.Start(t)
	phone := app.LoggedIn(apitest.Username, apitest.Password)
	tablet := app.LoggedIn(apitest.Username, apitest.Password)

	apitest.Expect(t, changePassword(phone, "wrong", nextPassword), http.StatusUnprocessableEntity, `"name":"currentPassword"`)
	apitest.Expect(t, changePassword(phone, "", nextPassword), http.StatusUnprocessableEntity, `"name":"currentPassword"`)
	apitest.Expect(t, changePassword(phone, apitest.Password, apitest.Password), http.StatusUnprocessableEntity, `"name":"newPassword"`)
	apitest.Expect(t, changePassword(phone, apitest.Password, "short"), http.StatusUnprocessableEntity, "Minimal 10 karakter.")

	apitest.Expect(t, changePassword(phone, apitest.Password, nextPassword), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusOK, "")
	tablet.ExpectMe(http.StatusUnauthorized, "")

	apitest.Expect(t, tablet.LogIn(apitest.Username, apitest.Password), http.StatusUnauthorized, "salah")
	apitest.Expect(t, tablet.LogIn(apitest.Username, nextPassword), http.StatusOK, "Dika")
}

func TestTemporaryPasswordOpensNothingElse(t *testing.T) {
	t.Parallel()
	app := apitest.Start(t)
	phone := app.LoggedIn(apitest.Username, apitest.Password)
	app.Exec("UPDATE employees SET password_temporary = true")

	phone.ExpectMe(http.StatusOK, `"passwordTemporary":true,"owner":false,"permissions":[]`)
	apitest.Expect(t, phone.Send(http.MethodGet, "/employees", nil), http.StatusForbidden, "")

	apitest.Expect(t, changePassword(phone, "", nextPassword), http.StatusNoContent, "")
	phone.ExpectMe(http.StatusOK, `"passwordTemporary":false,"owner":true,"permissions":["employees"`)
}

// An owner can be locked out by another owner too.
func TestResetOwnerPassword(t *testing.T) {
	t.Parallel()
	app := apitest.Start(t)
	phone := app.LoggedIn(apitest.Username, apitest.Password)
	app.Exec("UPDATE employees SET active = false, password_temporary = true")
	phone.ExpectMe(http.StatusUnauthorized, "")

	if err := auth.NewService(app.DB).ResetOwnerPassword(t.Context(), apitest.Username, nextPassword); err != nil {
		t.Fatal(err)
	}
	phone.ExpectMe(http.StatusUnauthorized, "")
	apitest.Expect(t, phone.LogIn(apitest.Username, nextPassword), http.StatusOK, `"passwordTemporary":false`)
}
