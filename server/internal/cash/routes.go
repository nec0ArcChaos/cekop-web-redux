package cash

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for the POS.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-cash-counts-today",
		Method:      http.MethodGet,
		Path:        "/cash-counts",
		Summary:     "List what was counted in the drawer today, the latest last",
		Metadata:    auth.Require(auth.TakeOrders),
	}, s.handleList)

	huma.Register(api, huma.Operation{
		OperationID: "add-cash-count",
		Method:      http.MethodPut,
		Path:        "/cash-counts/{id}",
		Summary:     "Save what was counted in the drawer",
		Description: "Sending the same count again changes nothing.",
		Metadata:    auth.Require(auth.TakeOrders),
	}, s.handleAdd)
}

type listOutput struct {
	Body []Count
}

func (s *Service) handleList(ctx context.Context, _ *struct{}) (*listOutput, error) {
	counts, err := s.listToday(ctx)
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: counts}, nil
}

type addInput struct {
	ID   string `path:"id" format:"uuid" doc:"A new one for every count, made by the POS"`
	Body CountInput
}

func (s *Service) handleAdd(ctx context.Context, input *addInput) (*struct{}, error) {
	return nil, s.add(ctx, auth.CurrentUser(ctx), input.ID, input.Body)
}
