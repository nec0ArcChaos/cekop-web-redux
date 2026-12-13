package roles

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for managing roles.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-roles",
		Method:      http.MethodGet,
		Path:        "/roles",
		Summary:     "List the roles that the user can give to employees",
		Metadata:    auth.Require(auth.ManageEmployees),
	}, s.handleList)

	huma.Register(api, huma.Operation{
		OperationID: "add-role",
		Method:      http.MethodPost,
		Path:        "/roles",
		Summary:     "Add a role",
		Metadata:    auth.OwnerOnly(),
	}, s.handleAdd)

	huma.Register(api, huma.Operation{
		OperationID: "edit-role",
		Method:      http.MethodPut,
		Path:        "/roles/{id}",
		Summary:     "Change a role's name or what it may do",
		Metadata:    auth.OwnerOnly(),
	}, s.handleEdit)

	huma.Register(api, huma.Operation{
		OperationID: "delete-role",
		Method:      http.MethodDelete,
		Path:        "/roles/{id}",
		Summary:     "Delete a role that no employee has",
		Metadata:    auth.OwnerOnly(),
	}, s.handleDelete)
}

type listOutput struct {
	Body []Role
}

func (s *Service) handleList(ctx context.Context, _ *struct{}) (*listOutput, error) {
	roles, err := List(ctx, s.queries, auth.CurrentUser(ctx))
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: roles}, nil
}

func (s *Service) handleAdd(ctx context.Context, input *struct{ Body RoleInput }) (*struct{}, error) {
	return nil, s.add(ctx, auth.CurrentUser(ctx), input.Body)
}

type editInput struct {
	ID   int64 `path:"id"`
	Body RoleInput
}

func (s *Service) handleEdit(ctx context.Context, input *editInput) (*struct{}, error) {
	return nil, s.edit(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}

type deleteInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleDelete(ctx context.Context, input *deleteInput) (*struct{}, error) {
	return nil, s.delete(ctx, auth.CurrentUser(ctx), input.ID)
}
