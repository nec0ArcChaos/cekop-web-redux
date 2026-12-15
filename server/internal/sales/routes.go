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
		OperationID: "save-sales",
		Method:      http.MethodPut,
		Path:        "/sales/{date}",
		Summary:     "Record what was sold on a day, or correct it",
		Metadata:    auth.Require(auth.RecordSales),
	}, s.handleSave)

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

type saveInput struct {
	Date string `path:"date" format:"date"`
	Body SalesInput
}

func (s *Service) handleSave(ctx context.Context, input *saveInput) (*struct{}, error) {
	return nil, s.save(ctx, auth.CurrentUser(ctx), input.Date, input.Body)
}

type cancelInput struct {
	Date string `path:"date" format:"date"`
	Body SalesCancellation
}

func (s *Service) handleCancel(ctx context.Context, input *cancelInput) (*struct{}, error) {
	return nil, s.cancel(ctx, auth.CurrentUser(ctx), input.Date, input.Body)
}
