package products

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for the menu. Everyone who works in the café can look
// at it and say that something is sold out, because whoever makes the last one
// knows that first.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-menu",
		Method:      http.MethodGet,
		Path:        "/menu",
		Summary:     "Get all products by category",
		Metadata:    auth.SignedIn(),
	}, s.handleMenu)

	huma.Register(api, huma.Operation{
		OperationID: "set-variant-sold-out",
		Method:      http.MethodPut,
		Path:        "/variants/{id}/sold-out",
		Summary:     "Say that a variant is sold out, or that it is back",
		Metadata:    auth.SignedIn(),
	}, s.handleSetSoldOut)

	huma.Register(api, huma.Operation{
		OperationID: "add-product",
		Method:      http.MethodPost,
		Path:        "/products",
		Summary:     "Add a product",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleAdd)

	huma.Register(api, huma.Operation{
		OperationID: "edit-product",
		Method:      http.MethodPut,
		Path:        "/products/{id}",
		Summary:     "Change a product, its variants or their prices",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleEdit)

	huma.Register(api, huma.Operation{
		OperationID: "set-product-active",
		Method:      http.MethodPut,
		Path:        "/products/{id}/active",
		Summary:     "Take a product off the menu, or put it back",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleSetActive)

	huma.Register(api, huma.Operation{
		OperationID: "import-menu",
		Method:      http.MethodPost,
		Path:        "/menu/import",
		Summary:     "Save the rows of a menu file, all of them or none",
		Description: "Products are found by the codes of their variants, or else by name. Variants that are not in the file stay as they are.",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleImport)

	huma.Register(api, huma.Operation{
		OperationID: "add-category",
		Method:      http.MethodPost,
		Path:        "/categories",
		Summary:     "Add a category",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleAddCategory)

	huma.Register(api, huma.Operation{
		OperationID: "edit-category",
		Method:      http.MethodPut,
		Path:        "/categories/{id}",
		Summary:     "Change a category's name",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleEditCategory)

	huma.Register(api, huma.Operation{
		OperationID: "delete-category",
		Method:      http.MethodDelete,
		Path:        "/categories/{id}",
		Summary:     "Delete a category without products",
		Metadata:    auth.Require(auth.ManageProducts),
	}, s.handleDeleteCategory)
}

type menuOutput struct {
	Body []Category
}

func (s *Service) handleMenu(ctx context.Context, _ *struct{}) (*menuOutput, error) {
	menu, err := s.menu(ctx)
	if err != nil {
		return nil, err
	}
	return &menuOutput{Body: menu}, nil
}

type importOutput struct {
	Body MenuChanges
}

func (s *Service) handleImport(ctx context.Context, input *struct{ Body MenuImport }) (*importOutput, error) {
	changes, err := s.importMenu(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &importOutput{Body: changes}, nil
}

type setSoldOutInput struct {
	ID   int64 `path:"id"`
	Body struct {
		SoldOut bool `json:"soldOut"`
	}
}

func (s *Service) handleSetSoldOut(ctx context.Context, input *setSoldOutInput) (*struct{}, error) {
	return nil, s.setSoldOut(ctx, auth.CurrentUser(ctx), input.ID, input.Body.SoldOut)
}

func (s *Service) handleAdd(ctx context.Context, input *struct{ Body ProductInput }) (*struct{}, error) {
	return nil, s.add(ctx, auth.CurrentUser(ctx), input.Body)
}

type editInput struct {
	ID   int64 `path:"id"`
	Body ProductEdit
}

func (s *Service) handleEdit(ctx context.Context, input *editInput) (*struct{}, error) {
	return nil, s.edit(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}

type setProductActiveInput struct {
	ID   int64 `path:"id"`
	Body struct {
		Active bool `json:"active"`
	}
}

func (s *Service) handleSetActive(ctx context.Context, input *setProductActiveInput) (*struct{}, error) {
	return nil, s.setActive(ctx, auth.CurrentUser(ctx), input.ID, input.Body.Active)
}

func (s *Service) handleAddCategory(ctx context.Context, input *struct{ Body CategoryInput }) (*struct{}, error) {
	return nil, s.addCategory(ctx, auth.CurrentUser(ctx), input.Body)
}

type editCategoryInput struct {
	ID   int64 `path:"id"`
	Body CategoryInput
}

func (s *Service) handleEditCategory(ctx context.Context, input *editCategoryInput) (*struct{}, error) {
	return nil, s.editCategory(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}

type deleteCategoryInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleDeleteCategory(ctx context.Context, input *deleteCategoryInput) (*struct{}, error) {
	return nil, s.deleteCategory(ctx, auth.CurrentUser(ctx), input.ID)
}
