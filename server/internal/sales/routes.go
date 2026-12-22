package sales

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for what is sold each day.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-sales",
		Method:      http.MethodGet,
		Path:        "/sales",
		Summary:     "List days with how much was sold",
		Metadata:    auth.Require(auth.RecordSales),
	}, s.handleList)

	huma.Register(api, huma.Operation{
		OperationID: "get-sales",
		Method:      http.MethodGet,
		Path:        "/sales/{date}",
		Summary:     "Get what was sold on a day",
		Metadata:    auth.Require(auth.RecordSales),
	}, s.handleGet)

	huma.Register(api, huma.Operation{
		OperationID: "import-sales",
		Method:      http.MethodPost,
		Path:        "/sales/import",
		Summary:     "Import the sales files of one or more days",
		Description: "A day that has sales already gets the ones in the file instead. Files without a signature need the finance permission.",
		Metadata:    auth.Require(auth.RecordSales),
	}, s.handleImport)

	huma.Register(api, huma.Operation{
		OperationID: "get-sales-report",
		Method:      http.MethodGet,
		Path:        "/sales/report",
		Summary:     "Get what was sold in a period, per day and per menu item",
		Metadata:    auth.Require(auth.SeeSalesReports),
	}, s.handleReport)

	huma.Register(api, huma.Operation{
		OperationID: "cancel-sales",
		Method:      http.MethodPut,
		Path:        "/sales/{date}/cancellation",
		Summary:     "Cancel what was recorded for a day",
		Metadata:    auth.Require(auth.SeeSalesReports),
	}, s.handleCancel)

	huma.Register(api, huma.Operation{
		OperationID: "list-cashier-keys",
		Method:      http.MethodGet,
		Path:        "/cashier-keys",
		Summary:     "List the keys of the POS tablets whose files can be imported",
		Metadata:    auth.OwnerOnly(),
	}, s.handleListKeys)

	huma.Register(api, huma.Operation{
		OperationID: "add-cashier-key",
		Method:      http.MethodPost,
		Path:        "/cashier-keys",
		Summary:     "Register the key of a POS tablet",
		Metadata:    auth.OwnerOnly(),
	}, s.handleAddKey)

	huma.Register(api, huma.Operation{
		OperationID: "remove-cashier-key",
		Method:      http.MethodDelete,
		Path:        "/cashier-keys/{id}",
		Summary:     "Stop importing files signed with a key",
		Metadata:    auth.OwnerOnly(),
	}, s.handleRemoveKey)
}

type listInput struct {
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day"`
}

type listOutput struct {
	Body []DayTotal
}

func (s *Service) handleList(ctx context.Context, input *listInput) (*listOutput, error) {
	days, err := s.days(ctx, auth.CurrentUser(ctx), input.From, input.To)
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: days}, nil
}

type reportInput struct {
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day"`
}

type reportOutput struct {
	Body Report
}

func (s *Service) handleReport(ctx context.Context, input *reportInput) (*reportOutput, error) {
	report, err := s.report(ctx, auth.CurrentUser(ctx), input.From, input.To)
	if err != nil {
		return nil, err
	}
	return &reportOutput{Body: report}, nil
}

type getInput struct {
	Date string `path:"date" format:"date"`
}

type getOutput struct {
	Body DaySales
}

func (s *Service) handleGet(ctx context.Context, input *getInput) (*getOutput, error) {
	day, err := s.day(ctx, auth.CurrentUser(ctx), input.Date)
	if err != nil {
		return nil, err
	}
	return &getOutput{Body: day}, nil
}

type importOutput struct {
	Body []ImportedDay
}

func (s *Service) handleImport(ctx context.Context, input *struct{ Body SalesImport }) (*importOutput, error) {
	days, err := s.importSales(ctx, auth.CurrentUser(ctx), input.Body)
	if err != nil {
		return nil, err
	}
	return &importOutput{Body: days}, nil
}

type cancelInput struct {
	Date string `path:"date" format:"date"`
	Body SalesCancellation
}

func (s *Service) handleCancel(ctx context.Context, input *cancelInput) (*struct{}, error) {
	return nil, s.cancel(ctx, auth.CurrentUser(ctx), input.Date, input.Body)
}

type listKeysOutput struct {
	Body []CashierKey
}

func (s *Service) handleListKeys(ctx context.Context, _ *struct{}) (*listKeysOutput, error) {
	keys, err := s.listKeys(ctx)
	if err != nil {
		return nil, err
	}
	return &listKeysOutput{Body: keys}, nil
}

func (s *Service) handleAddKey(ctx context.Context, input *struct{ Body CashierKeyInput }) (*struct{}, error) {
	return nil, s.addKey(ctx, auth.CurrentUser(ctx), input.Body)
}

type removeKeyInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleRemoveKey(ctx context.Context, input *removeKeyInput) (*struct{}, error) {
	return nil, s.removeKey(ctx, auth.CurrentUser(ctx), input.ID)
}
