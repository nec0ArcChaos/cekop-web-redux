package expenses

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for expenses and their categories.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-expenses",
		Method:      http.MethodGet,
		Path:        "/expenses",
		Summary:     "List the expenses from one date to another, the newest first",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleList)

	huma.Register(api, huma.Operation{
		OperationID:   "add-expense",
		Method:        http.MethodPost,
		Path:          "/expenses",
		Summary:       "Write down an expense",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageFinance),
	}, s.handleAdd)

	huma.Register(api, huma.Operation{
		OperationID: "import-expenses",
		Method:      http.MethodPost,
		Path:        "/expenses/import",
		Summary:     "Add the expenses of a file",
		Description: "Rows that are exactly the same as an expense that is there already are skipped.",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleImport)

	huma.Register(api, huma.Operation{
		OperationID: "get-expense",
		Method:      http.MethodGet,
		Path:        "/expenses/{id}",
		Summary:     "Get an expense",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleGet)

	huma.Register(api, huma.Operation{
		OperationID: "cancel-expense",
		Method:      http.MethodPut,
		Path:        "/expenses/{id}/cancellation",
		Summary:     "Cancel an expense that was wrong",
		Description: "It is kept, with the reason, and no longer counts.",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleCancel)

	huma.Register(api, huma.Operation{
		OperationID: "list-expense-categories",
		Method:      http.MethodGet,
		Path:        "/expense-categories",
		Summary:     "List the expense categories",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleListCategories)

	huma.Register(api, huma.Operation{
		OperationID:   "add-expense-category",
		Method:        http.MethodPost,
		Path:          "/expense-categories",
		Summary:       "Add an expense category",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageFinance),
	}, s.handleAddCategory)

	huma.Register(api, huma.Operation{
		OperationID: "rename-expense-category",
		Method:      http.MethodPut,
		Path:        "/expense-categories/{id}",
		Summary:     "Rename an expense category",
		Description: "The expenses that have it keep it, with the new name.",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleRenameCategory)

	huma.Register(api, huma.Operation{
		OperationID: "delete-expense-category",
		Method:      http.MethodDelete,
		Path:        "/expense-categories/{id}",
		Summary:     "Delete an expense category that no expense has",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleDeleteCategory)
}

type listInput struct {
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day"`
}

type listOutput struct {
	Body []Expense
}

func (s *Service) handleList(ctx context.Context, input *listInput) (*listOutput, error) {
	expenses, err := s.list(ctx, input.From, input.To)
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: expenses}, nil
}

type expenseOutput struct {
	Body Expense
}

func (s *Service) handleAdd(ctx context.Context, input *struct{ Body ExpenseInput }) (*expenseOutput, error) {
	added, err := s.add(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &expenseOutput{Body: added}, nil
}

type importOutput struct {
	Body ImportedExpenses
}

func (s *Service) handleImport(ctx context.Context, input *struct{ Body ExpenseImport }) (*importOutput, error) {
	imported, err := s.importRows(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &importOutput{Body: imported}, nil
}

type idInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleGet(ctx context.Context, input *idInput) (*expenseOutput, error) {
	expense, err := get(ctx, s.queries, input.ID)
	if err != nil {
		return nil, err
	}
	return &expenseOutput{Body: expense}, nil
}

type cancelInput struct {
	ID   int64 `path:"id"`
	Body ExpenseCancellation
}

func (s *Service) handleCancel(ctx context.Context, input *cancelInput) (*expenseOutput, error) {
	expense, err := s.cancel(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
	if err != nil {
		return nil, err
	}
	return &expenseOutput{Body: expense}, nil
}

type categoriesOutput struct {
	Body []ExpenseCategory
}

func (s *Service) handleListCategories(ctx context.Context, _ *struct{}) (*categoriesOutput, error) {
	categories, err := s.categories(ctx)
	if err != nil {
		return nil, err
	}
	return &categoriesOutput{Body: categories}, nil
}

type categoryOutput struct {
	Body ExpenseCategory
}

func (s *Service) handleAddCategory(ctx context.Context, input *struct{ Body ExpenseCategoryInput }) (*categoryOutput, error) {
	added, err := s.addCategory(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &categoryOutput{Body: added}, nil
}

type renameInput struct {
	ID   int64 `path:"id"`
	Body ExpenseCategoryInput
}

func (s *Service) handleRenameCategory(ctx context.Context, input *renameInput) (*struct{}, error) {
	return nil, s.renameCategory(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}

func (s *Service) handleDeleteCategory(ctx context.Context, input *idInput) (*struct{}, error) {
	return nil, s.deleteCategory(ctx, auth.CurrentUser(ctx), input.ID)
}
