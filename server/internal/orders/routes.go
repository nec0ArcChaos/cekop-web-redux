package orders

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for the POS.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-orders-today",
		Method:      http.MethodGet,
		Path:        "/orders/today",
		Summary:     "Get the number of the last order today",
		Metadata:    auth.Require(auth.TakeOrders),
	}, s.handleToday)

	huma.Register(api, huma.Operation{
		OperationID: "add-order",
		Method:      http.MethodPut,
		Path:        "/orders/{id}",
		Summary:     "Save an order that has been paid",
		Description: "Sending the same order again changes nothing.",
		Metadata:    auth.Require(auth.TakeOrders),
	}, s.handleAdd)
}

type todayOutput struct {
	Body Today
}

func (s *Service) handleToday(ctx context.Context, _ *struct{}) (*todayOutput, error) {
	today, err := s.today(ctx)
	if err != nil {
		return nil, err
	}
	return &todayOutput{Body: today}, nil
}

type addInput struct {
	ID   string `path:"id" format:"uuid" doc:"A new one for every order, made by the POS"`
	Body OrderInput
}

func (s *Service) handleAdd(ctx context.Context, input *addInput) (*struct{}, error) {
	return nil, s.add(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}
