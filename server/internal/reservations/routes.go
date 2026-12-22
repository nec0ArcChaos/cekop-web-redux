package reservations

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

// Register adds the routes for managing reservations and their settings.
func (s *Service) Register(api huma.API) {
	s.registerSettings(api)
	s.registerBartenders(api)
	s.registerPayments(api)

	huma.Register(api, huma.Operation{
		OperationID: "list-reservations",
		Method:      http.MethodGet,
		Path:        "/reservations",
		Summary:     "List the reservations on a date by time",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleList)

	huma.Register(api, huma.Operation{
		OperationID: "list-waiting-reservations",
		Method:      http.MethodGet,
		Path:        "/reservations/waiting",
		Summary:     "List the reservations that need an answer, on any date",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleListWaiting)

	huma.Register(api, huma.Operation{
		OperationID: "list-reservation-days",
		Method:      http.MethodGet,
		Path:        "/reservations/days",
		Summary:     "List days with their sessions, and which of them are taken",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleDays)

	huma.Register(api, huma.Operation{
		OperationID: "get-reservation-options",
		Method:      http.MethodGet,
		Path:        "/reservations/options",
		Summary:     "Get what the staff need to answer a request",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleOptions)

	huma.Register(api, huma.Operation{
		OperationID: "get-reservation-news",
		Method:      http.MethodGet,
		Path:        "/reservations/news",
		Summary:     "Find out whether any reservation has changed",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleNews)

	huma.Register(api, huma.Operation{
		OperationID: "get-reservation",
		Method:      http.MethodGet,
		Path:        "/reservations/{id}",
		Summary:     "Get one reservation",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleGet)

	huma.Register(api, huma.Operation{
		OperationID:   "add-reservation",
		Method:        http.MethodPost,
		Path:          "/reservations",
		Summary:       "Add a reservation that did not come from the website",
		DefaultStatus: http.StatusCreated,
		Metadata:      auth.Require(auth.ManageReservations),
	}, s.handleAdd)

	huma.Register(api, huma.Operation{
		OperationID: "edit-reservation",
		Method:      http.MethodPut,
		Path:        "/reservations/{id}",
		Summary:     "Change a reservation that is not over yet",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleEdit)

	huma.Register(api, huma.Operation{
		OperationID: "confirm-reservation",
		Method:      http.MethodPut,
		Path:        "/reservations/{id}/confirmation",
		Summary:     "Confirm a reservation with a bartender and a menu",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleConfirm)

	huma.Register(api, huma.Operation{
		OperationID: "set-reservation-status",
		Method:      http.MethodPut,
		Path:        "/reservations/{id}/status",
		Summary:     "Change the status to one of the next ones",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handleSetStatus)
}

type listInput struct {
	Date string `query:"date" format:"date" required:"true"`
}

type listOutput struct {
	Body []Reservation
}

func (s *Service) handleList(ctx context.Context, input *listInput) (*listOutput, error) {
	reservations, err := s.list(ctx, input.Date)
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: reservations}, nil
}

func (s *Service) handleListWaiting(ctx context.Context, _ *struct{}) (*listOutput, error) {
	reservations, err := s.listWaiting(ctx)
	if err != nil {
		return nil, err
	}
	return &listOutput{Body: reservations}, nil
}

type daysInput struct {
	From string `query:"from" format:"date" required:"true"`
	To   string `query:"to" format:"date" required:"true" doc:"The last day"`
}

type daysOutput struct {
	Body []ReservationDay
}

func (s *Service) handleDays(ctx context.Context, input *daysInput) (*daysOutput, error) {
	days, err := s.days(ctx, input.From, input.To)
	if err != nil {
		return nil, err
	}
	return &daysOutput{Body: days}, nil
}

type optionsOutput struct {
	Body ReservationOptions
}

func (s *Service) handleOptions(ctx context.Context, _ *struct{}) (*optionsOutput, error) {
	options, err := s.options(ctx)
	if err != nil {
		return nil, err
	}
	return &optionsOutput{Body: options}, nil
}

type newsOutput struct {
	Body ReservationNews
}

func (s *Service) handleNews(ctx context.Context, _ *struct{}) (*newsOutput, error) {
	news, err := s.news(ctx, auth.CurrentUser(ctx))
	if err != nil {
		return nil, err
	}
	return &newsOutput{Body: news}, nil
}

type output struct {
	Body Reservation
}

type getInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleGet(ctx context.Context, input *getInput) (*output, error) {
	return respond(get(ctx, s.queries, input.ID))
}

func (s *Service) handleAdd(ctx context.Context, input *struct{ Body ReservationInput }) (*output, error) {
	return respond(s.add(ctx, auth.CurrentUser(ctx), input.Body))
}

type editInput struct {
	ID   int64 `path:"id"`
	Body ReservationEdit
}

func (s *Service) handleEdit(ctx context.Context, input *editInput) (*output, error) {
	return respond(s.edit(ctx, auth.CurrentUser(ctx), input.ID, input.Body))
}

type confirmInput struct {
	ID   int64 `path:"id"`
	Body ReservationConfirmation
}

func (s *Service) handleConfirm(ctx context.Context, input *confirmInput) (*output, error) {
	return respond(s.confirm(ctx, auth.CurrentUser(ctx), input.ID, input.Body))
}

type setStatusInput struct {
	ID   int64 `path:"id"`
	Body ReservationStatusChange
}

func (s *Service) handleSetStatus(ctx context.Context, input *setStatusInput) (*output, error) {
	return respond(s.setStatus(ctx, auth.CurrentUser(ctx), input.ID, input.Body))
}

func respond(reservation Reservation, err error) (*output, error) {
	if err != nil {
		return nil, err
	}
	return &output{Body: reservation}, nil
}
