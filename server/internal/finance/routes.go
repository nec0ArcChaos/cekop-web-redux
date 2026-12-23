package finance

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for the overview of the money.
func (s *Service) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-finance",
		Method:      http.MethodGet,
		Path:        "/finance",
		Summary:     "Get what was earned, spent and left over from one date to another",
		Description: "The café earns what was sold on a day, the reservations what was paid on it. Cancelled sales, payments and expenses do not count.",
		Metadata:    auth.Require(auth.ManageFinance),
	}, s.handleGet)
}

type getInput struct {
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day. Today at the latest"`
	Step Step   `query:"step" default:"day" doc:"A period for every day, or for every month"`
}

type getOutput struct {
	Body Finance
}

func (s *Service) handleGet(ctx context.Context, input *getInput) (*getOutput, error) {
	finance, err := s.overview(ctx, input.From, input.To, input.Step)
	if err != nil {
		return nil, err
	}
	return &getOutput{Body: finance}, nil
}
