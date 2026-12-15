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
		OperationID: "get-reservation-calendar",
		Method:      http.MethodGet,
		Path:        "/reservations/calendar",
		Summary:     "Get the days that can be booked, and what the form offers",
	}, s.handleCalendar)

	huma.Register(api, huma.Operation{
		OperationID:   "send-reservation",
		Method:        http.MethodPost,
		Path:          "/reservations",
		Summary:       "Send a request for a reservation",
		DefaultStatus: http.StatusCreated,
		MaxBodyBytes:  8 << 10,
	}, s.handleRequest)
}

type calendarOutput struct {
	Body Calendar
}

func (s *Service) handleCalendar(ctx context.Context, _ *struct{}) (*calendarOutput, error) {
	calendar, err := s.calendar(ctx)
	if err != nil {
		return nil, err
	}
	return &calendarOutput{Body: calendar}, nil
}

func (s *Service) handleRequest(ctx context.Context, input *struct{ Body WebsiteRequest }) (*struct{}, error) {
	return nil, s.request(ctx, input.Body)
}
