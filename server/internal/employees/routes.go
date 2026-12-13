package employees

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for managing employees.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-employees",
		Method:      http.MethodGet,
		Path:        "/employees",
		Summary:     "List all employees by name",
		Metadata:    auth.Require(auth.ManageEmployees),
	}, s.handleList)

	huma.Register(api, huma.Operation{
		OperationID:   "add-employee",
		Method:        http.MethodPost,
		Path:          "/employees",
		Summary:       "Add an employee",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageEmployees),
	}, s.handleAdd)

	huma.Register(api, huma.Operation{
		OperationID: "edit-employee",
		Method:      http.MethodPut,
		Path:        "/employees/{id}",
		Summary:     "Change an employee's name, username or role",
		Metadata:    auth.Require(auth.ManageEmployees),
	}, s.handleEdit)

	huma.Register(api, huma.Operation{
		OperationID: "set-employee-active",
		Method:      http.MethodPut,
		Path:        "/employees/{id}/active",
		Summary:     "Switch an employee's account on or off",
		Metadata:    auth.Require(auth.ManageEmployees),
	}, s.handleSetActive)

	huma.Register(api, huma.Operation{
		OperationID: "reset-employee-password",
		Method:      http.MethodPost,
		Path:        "/employees/{id}/temporary-password",
		Summary:     "Replace an employee's password with a temporary one",
		Metadata:    auth.Require(auth.ManageEmployees),
	}, s.handleResetPassword)

	huma.Register(api, huma.Operation{
		OperationID: "list-roles",
		Method:      http.MethodGet,
		Path:        "/roles",
		Summary:     "List the roles an employee can have",
		Metadata:    auth.Require(auth.ManageEmployees),
	}, s.handleListRoles)
}

type listOutput struct {
	Body []Employee
}

func (s *Service) handleList(ctx context.Context, _ *struct{}) (*listOutput, error) {
	employees, err := s.list(ctx)
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: employees}, nil
}

type loginOutput struct {
	Body TemporaryLogin
}

func (s *Service) handleAdd(ctx context.Context, input *struct{ Body EmployeeInput }) (*loginOutput, error) {
	login, err := s.add(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &loginOutput{Body: login}, nil
}

type editInput struct {
	ID   int64 `path:"id"`
	Body EmployeeInput
}

func (s *Service) handleEdit(ctx context.Context, input *editInput) (*struct{}, error) {
	return nil, s.edit(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}

type setActiveInput struct {
	ID   int64 `path:"id"`
	Body struct {
		Active bool `json:"active"`
	}
}

func (s *Service) handleSetActive(ctx context.Context, input *setActiveInput) (*struct{}, error) {
	return nil, s.setActive(ctx, auth.CurrentUser(ctx), input.ID, input.Body.Active)
}

type resetPasswordInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleResetPassword(ctx context.Context, input *resetPasswordInput) (*loginOutput, error) {
	login, err := s.resetPassword(ctx, auth.CurrentUser(ctx), input.ID)
	if err != nil {
		return nil, err
	}
	return &loginOutput{Body: login}, nil
}

type rolesOutput struct {
	Body []Role
}

func (s *Service) handleListRoles(ctx context.Context, _ *struct{}) (*rolesOutput, error) {
	roles, err := s.listRoles(ctx)
	if err != nil {
		return nil, err
	}
	return &rolesOutput{Body: roles}, nil
}
