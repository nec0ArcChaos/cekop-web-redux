package reservations

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
)

// RegisterWebsite adds the routes of the gateway, which everyone on the
// internet can use. They must never be added to the API of the back office.
func (s *Service) RegisterWebsite(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-reservation-availability",
		Method:      http.MethodGet,
		Path:        "/reservations/availability",
		Summary:     "Find out whether a request can still get a session, and when there are sessions",
	}, s.handleAvailability)

	huma.Register(api, huma.Operation{
		OperationID:   "send-reservation",
		Method:        http.MethodPost,
		Path:          "/reservations",
		Summary:       "Send a request for a reservation, which gets the first free session",
		DefaultStatus: http.StatusCreated,
		MaxBodyBytes:  8 << 10,
	}, s.handleRequest)
}

type availabilityOutput struct {
	Body Availability
}

func (s *Service) handleAvailability(ctx context.Context, _ *struct{}) (*availabilityOutput, error) {
	availability, err := s.availability(ctx)
	if err != nil {
		return nil, err
	}
	return &availabilityOutput{Body: availability}, nil
}

func (s *Service) handleRequest(ctx context.Context, input *struct{ Body WebsiteRequest }) (*struct{}, error) {
	return nil, s.request(ctx, input.Body)
}
