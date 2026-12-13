// Package roles manages what employees may do, which depends on their role.
package roles

import (
	"context"
	"errors"
	"net/http"
	"slices"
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
	errNotFound  = apierror.New(http.StatusNotFound, "Peran ini tidak ditemukan.")
	errOwnerRole = apierror.New(http.StatusConflict, "Peran pemilik tidak bisa diubah atau dihapus.")
	errInUse     = apierror.New(http.StatusConflict, "Masih ada karyawan dengan peran ini. Ganti dulu peran mereka.")
)

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

type Role struct {
	ID            int64             `json:"id"`
	Name          string            `json:"name"`
	Owner         bool              `json:"owner" doc:"Whether this is the owner's role, which cannot be changed"`
	Permissions   []auth.Permission `json:"permissions"`
	EmployeeCount int64             `json:"employeeCount" doc:"Also counts employees who are switched off"`
}

// RoleInput is what someone fills in about a role.
type RoleInput struct {
	Name        string            `json:"name" maxLength:"50"`
	Permissions []auth.Permission `json:"permissions"`
}

// clean returns the name and the permissions as they will be saved.
func (in RoleInput) clean() (string, []string, error) {
	name := strings.TrimSpace(in.Name)
	if auth.CheckName(name) != nil {
		return "", nil, apierror.Invalid("name", "Wajib diisi.")
	}
	permissions := make([]string, len(in.Permissions))
	for i, permission := range in.Permissions {
		permissions[i] = string(permission)
	}
	slices.Sort(permissions)
	return name, slices.Compact(permissions), nil
}

// List returns the roles that a user can give to employees. Nobody can hand out
// more than they may do themselves, so only owners get all of the roles.
func List(ctx context.Context, queries *dbgen.Queries, user auth.User) ([]Role, error) {
	rows, err := queries.ListRoles(ctx)
	if err != nil {
		return nil, err
	}
	roles := []Role{}
	for _, row := range rows {
		role := Role{
			ID:            row.ID,
			Name:          row.Name,
			Owner:         row.IsOwner,
			Permissions:   auth.Granted(row.IsOwner, row.Permissions),
			EmployeeCount: row.EmployeeCount,
		}
		if covers(user, role) {
			roles = append(roles, role)
		}
	}
	return roles, nil
}

// covers reports whether the user may do everything that the role allows.
func covers(user auth.User, role Role) bool {
	if role.Owner {
		return user.Owner
	}
	return !slices.ContainsFunc(role.Permissions, func(permission auth.Permission) bool {
		return !slices.Contains(user.Permissions, permission)
	})
}

func (s *Service) add(ctx context.Context, by auth.User, input RoleInput) error {
	name, permissions, err := input.clean()
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.AddRole(ctx, dbgen.AddRoleParams{Name: name, Permissions: permissions})
		if err != nil {
			return explain(err)
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "role.added",
			SubjectID:  id,
			Details:    map[string]any{"name": name, "permissions": permissions},
		})
	})
}

// edit works at once for everyone with the role, because the permissions are
// looked up on every request.
func (s *Service) edit(ctx context.Context, by auth.User, id int64, input RoleInput) error {
	name, permissions, err := input.clean()
	if err != nil {
		return err
	}
	return s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockRoleRow) error {
		err := queries.EditRole(ctx, dbgen.EditRoleParams{ID: id, Name: name, Permissions: permissions})
		if err != nil {
			return explain(err)
		}

		changes := changelog.Changed(map[string]changelog.Change{
			"name":        {From: before.Name, To: name},
			"permissions": {From: before.Permissions, To: permissions},
		})
		if len(changes) == 0 {
			return nil
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "role.edited",
			SubjectID:  id,
			Details:    map[string]any{"name": name, "changes": changes},
		})
	})
}

func (s *Service) delete(ctx context.Context, by auth.User, id int64) error {
	return s.change(ctx, id, func(queries *dbgen.Queries, before dbgen.LockRoleRow) error {
		if err := queries.DeleteRole(ctx, id); err != nil {
			return explain(err)
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "role.deleted",
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name, "permissions": before.Permissions},
		})
	})
}

// change runs a transaction that gets the role as it was before. Nobody else
// can change the role until it is done.
func (s *Service) change(ctx context.Context, id int64, run func(*dbgen.Queries, dbgen.LockRoleRow) error) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		before, err := queries.LockRole(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNotFound
		}
		if err != nil {
			return err
		}
		if before.IsOwner {
			return errOwnerRole
		}
		slices.Sort(before.Permissions) // like the new ones, so that they can be compared
		return run(queries, before)
	})
}

// explain describes the mistakes that only the database can notice.
func explain(err error) error {
	if problem, ok := errors.AsType[*pgconn.PgError](err); ok {
		switch problem.ConstraintName {
		case "roles_name_key":
			return apierror.Invalid("name", "Nama ini sudah dipakai.")
		case "employees_role_id_fkey":
			return errInUse
		}
	}
	return err
}
