// Package employees manages the accounts of everyone who works in the café.
package employees

import (
	"context"
	"errors"
	"maps"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var (
	errNotFound      = apierror.New(http.StatusNotFound, "Karyawan ini tidak ditemukan.")
	errOwnPassword   = apierror.New(http.StatusConflict, "Ganti passwordmu sendiri di halaman Akun.")
	errSwitchOffSelf = apierror.New(http.StatusConflict, "Kamu tidak bisa menonaktifkan akunmu sendiri.")
)

type Service struct {
	db       *pgxpool.Pool
	queries  *dbgen.Queries
	accounts *auth.Service
}

func NewService(db *pgxpool.Pool, accounts *auth.Service) *Service {
	return &Service{db: db, queries: dbgen.New(db), accounts: accounts}
}

type Role struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

type Employee struct {
	ID                int64  `json:"id"`
	Name              string `json:"name"`
	Username          string `json:"username"`
	Role              Role   `json:"role"`
	Active            bool   `json:"active" doc:"Whether the employee can log in"`
	PasswordTemporary bool   `json:"passwordTemporary" doc:"Whether the employee still has to choose a password"`
}

// EmployeeInput is what someone fills in about an employee.
type EmployeeInput struct {
	Name     string `json:"name" maxLength:"100"`
	Username string `json:"username" maxLength:"50"`
	RoleID   int64  `json:"roleId"`
}

// clean returns the input as it will be saved.
func (in EmployeeInput) clean() (EmployeeInput, error) {
	in.Name = strings.TrimSpace(in.Name)
	in.Username = auth.CleanUsername(in.Username)
	if auth.CheckName(in.Name) != nil {
		return in, apierror.Invalid("name", "Wajib diisi.")
	}
	if auth.CheckUsername(in.Username) != nil {
		return in, apierror.Invalid("username", "Pakai 3 sampai 30 huruf kecil atau angka. Titik, strip, dan garis bawah juga boleh.")
	}
	return in, nil
}

// TemporaryLogin is what an employee needs to log in and choose a password.
type TemporaryLogin struct {
	Name     string `json:"name"`
	Username string `json:"username"`
	Password string `json:"password" doc:"Cannot be shown again, because only its hash is stored"`
}

func (s *Service) list(ctx context.Context) ([]Employee, error) {
	rows, err := s.queries.ListEmployees(ctx)
	if err != nil {
		return nil, err
	}
	employees := make([]Employee, len(rows))
	for i, row := range rows {
		employees[i] = Employee{
			ID:                row.ID,
			Name:              row.Name,
			Username:          row.Username,
			Role:              Role{ID: row.RoleID, Name: row.Role},
			Active:            row.Active,
			PasswordTemporary: row.PasswordTemporary,
		}
	}
	return employees, nil
}

func (s *Service) listRoles(ctx context.Context) ([]Role, error) {
	rows, err := s.queries.ListRoles(ctx)
	if err != nil {
		return nil, err
	}
	roles := make([]Role, len(rows))
	for i, row := range rows {
		roles[i] = Role(row)
	}
	return roles, nil
}

func (s *Service) add(ctx context.Context, by auth.User, input EmployeeInput) (TemporaryLogin, error) {
	input, err := input.clean()
	if err != nil {
		return TemporaryLogin{}, err
	}
	password, hash := auth.NewTemporaryPassword()

	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		role, err := findRole(ctx, queries, input.RoleID)
		if err != nil {
			return err
		}
		id, err := queries.AddEmployee(ctx, dbgen.AddEmployeeParams{
			Name:         input.Name,
			Username:     input.Username,
			RoleID:       input.RoleID,
			PasswordHash: hash,
		})
		if err != nil {
			return usernameTaken(err)
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "employee.added",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "username": input.Username, "role": role},
		})
	})
	if err != nil {
		return TemporaryLogin{}, err
	}
	return TemporaryLogin{Name: input.Name, Username: input.Username, Password: password}, nil
}

func (s *Service) edit(ctx context.Context, by auth.User, id int64, input EmployeeInput) error {
	input, err := input.clean()
	if err != nil {
		return err
	}
	return s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockEmployeeRow) error {
		// Otherwise the only owner could give up the role by accident.
		if id == by.ID && input.RoleID != before.RoleID {
			return apierror.Invalid("roleId", "Kamu tidak bisa mengubah peranmu sendiri.")
		}
		role, err := findRole(ctx, queries, input.RoleID)
		if err != nil {
			return err
		}
		err = queries.EditEmployee(ctx, dbgen.EditEmployeeParams{
			ID:       id,
			Name:     input.Name,
			Username: input.Username,
			RoleID:   input.RoleID,
		})
		if err != nil {
			return usernameTaken(err)
		}

		changes := map[string]changelog.Change{
			"name":     {From: before.Name, To: input.Name},
			"username": {From: before.Username, To: input.Username},
			"role":     {From: before.Role, To: role},
		}
		maps.DeleteFunc(changes, func(_ string, change changelog.Change) bool { return change.From == change.To })
		if len(changes) == 0 {
			return nil
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "employee.edited",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "changes": changes},
		})
	})
}

// setActive decides whether an employee can log in. Switching someone off logs
// them out at once. Their history stays, so nobody is ever deleted.
func (s *Service) setActive(ctx context.Context, by auth.User, id int64, active bool) error {
	if id == by.ID && !active {
		return errSwitchOffSelf
	}
	return s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockEmployeeRow) error {
		if before.Active == active {
			return nil
		}
		err := queries.SetEmployeeActive(ctx, dbgen.SetEmployeeActiveParams{ID: id, Active: active})
		if err != nil {
			return err
		}
		action := "employee.switched_on"
		if !active {
			action = "employee.switched_off"
			if err := queries.DeleteEmployeeSessions(ctx, id); err != nil {
				return err
			}
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     action,
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name},
		})
	})
}

func (s *Service) resetPassword(ctx context.Context, by auth.User, id int64) (TemporaryLogin, error) {
	// Otherwise the current password would not be needed to change your own.
	if id == by.ID {
		return TemporaryLogin{}, errOwnPassword
	}
	var login TemporaryLogin
	err := s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockEmployeeRow) error {
		password, err := s.accounts.ResetPassword(ctx, queries, id, before.Username)
		if err != nil {
			return err
		}
		login = TemporaryLogin{Name: before.Name, Username: before.Username, Password: password}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "employee.password_reset",
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name},
		})
	})
	return login, err
}

// change runs a transaction that gets the employee as it was before. Nobody
// else can change the employee until it is done.
func (s *Service) change(ctx context.Context, id int64, run func(*dbgen.Queries, dbgen.LockEmployeeRow) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		before, err := queries.LockEmployee(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		return run(queries, before)
	})
}

// findRole returns the name of a role.
func findRole(ctx context.Context, queries *dbgen.Queries, id int64) (string, error) {
	name, err := queries.GetRoleName(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", apierror.Invalid("roleId", "Peran ini tidak ada lagi. Pilih yang lain.")
	}
	return name, err
}

// usernameTaken explains the one mistake that only the database can notice.
func usernameTaken(err error) error {
	if problem, ok := errors.AsType[*pgconn.PgError](err); ok && problem.ConstraintName == "employees_username_key" {
		return apierror.Invalid("username", "Username ini sudah dipakai.")
	}
	return err
}
