package reservations

import (
	"context"
	"errors"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

var errNoBartender = apierror.New(http.StatusNotFound, "Bartender ini tidak ditemukan.")

// Bartender is someone who visits customers. Bartenders do not log in, so the
// café only keeps their names.
type Bartender struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Active bool   `json:"active" doc:"Whether they still work at the café. Only those can be chosen for a reservation"`
}

type BartenderName struct {
	Name string `json:"name" maxLength:"100"`
}

type BartenderEdit struct {
	BartenderName
	Active bool `json:"active"`
}

func listBartenders(ctx context.Context, queries *dbgen.Queries, onlyActive bool) ([]Bartender, error) {
	rows, err := queries.ListBartenders(ctx)
	if err != nil {
		return nil, err
	}
	bartenders := []Bartender{}
	for _, row := range rows {
		if row.Active || !onlyActive {
			bartenders = append(bartenders, Bartender{ID: row.ID, Name: row.Name, Active: row.Active})
		}
	}
	return bartenders, nil
}

func (s *Service) addBartender(ctx context.Context, by auth.User, input BartenderName) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		name, err := checkBartenderName(ctx, queries, 0, input.Name)
		if err != nil {
			return err
		}
		id, err := queries.AddBartender(ctx, name)
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "bartender.added",
			SubjectID:  id,
			Details:    map[string]any{"name": name},
		})
	})
}

// editBartender also takes someone off the list, or puts them back on it. The
// reservations they had keep their name.
func (s *Service) editBartender(ctx context.Context, by auth.User, id int64, input BartenderEdit) error {
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		before, err := queries.GetBartender(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errNoBartender
		}
		if err != nil {
			return err
		}
		name := plainText(input.Name, false)
		if input.Active {
			if name, err = checkBartenderName(ctx, queries, id, input.Name); err != nil {
				return err
			}
		} else if name == "" {
			return apierror.Invalid("name", "Wajib diisi.")
		}
		err = queries.EditBartender(ctx, dbgen.EditBartenderParams{ID: id, Name: name, Active: input.Active})
		if err != nil {
			return err
		}
		changes := changelog.Changed(map[string]changelog.Change{
			"name":   {From: before.Name, To: name},
			"active": {From: before.Active, To: input.Active},
		})
		if len(changes) == 0 {
			return nil
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "bartender.edited",
			SubjectID:  id,
			Details:    map[string]any{"name": name, "changes": changes},
		})
	})
}

// checkBartenderName returns the name as it will be saved.
func checkBartenderName(ctx context.Context, queries *dbgen.Queries, id int64, written string) (string, error) {
	name := plainText(written, false)
	if name == "" {
		return name, apierror.Invalid("name", "Wajib diisi.")
	}
	taken, err := queries.IsBartenderNameTaken(ctx, dbgen.IsBartenderNameTakenParams{ID: id, Name: name})
	if err != nil {
		return name, err
	}
	if taken {
		return name, apierror.Invalid("name", "Sudah ada bartender dengan nama ini. Tambahkan nama belakang atau julukannya.")
	}
	return name, nil
}

func (s *Service) registerBartenders(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-bartenders",
		Method:      http.MethodGet,
		Path:        "/bartenders",
		Summary:     "List the bartenders, also those who left",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleBartenders)

	huma.Register(api, huma.Operation{
		OperationID:   "add-bartender",
		Method:        http.MethodPost,
		Path:          "/bartenders",
		Summary:       "Add a bartender",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageReservationSettings),
	}, s.handleAddBartender)

	huma.Register(api, huma.Operation{
		OperationID: "edit-bartender",
		Method:      http.MethodPut,
		Path:        "/bartenders/{id}",
		Summary:     "Rename a bartender, or take them off the list",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleEditBartender)
}

type bartendersOutput struct {
	Body []Bartender
}

func (s *Service) handleBartenders(ctx context.Context, _ *struct{}) (*bartendersOutput, error) {
	bartenders, err := listBartenders(ctx, s.queries, false)
	if err != nil {
		return nil, err
	}
	return &bartendersOutput{Body: bartenders}, nil
}

func (s *Service) handleAddBartender(ctx context.Context, input *struct{ Body BartenderName }) (*struct{}, error) {
	return nil, s.addBartender(ctx, auth.CurrentUser(ctx), input.Body)
}

type editBartenderInput struct {
	ID   int64 `path:"id"`
	Body BartenderEdit
}

func (s *Service) handleEditBartender(ctx context.Context, input *editBartenderInput) (*struct{}, error) {
	return nil, s.editBartender(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}
