package reservations

import (
	"context"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
)

func (s *Service) registerSettings(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "get-reservation-settings",
		Method:      http.MethodGet,
		Path:        "/reservations/settings",
		Summary:     "Get the schedule and the messages to customers",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleSettings)

	huma.Register(api, huma.Operation{
		OperationID: "edit-reservation-schedule",
		Method:      http.MethodPut,
		Path:        "/reservations/settings/schedule",
		Summary:     "Change when there are sessions, and which of them requests get",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleEditSchedule)

	huma.Register(api, huma.Operation{
		OperationID: "edit-reservation-messages",
		Method:      http.MethodPut,
		Path:        "/reservations/settings/messages",
		Summary:     "Change the messages to customers",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleEditMessages)

	huma.Register(api, huma.Operation{
		OperationID: "edit-reservation-website",
		Method:      http.MethodPut,
		Path:        "/reservations/settings/website",
		Summary:     "Change what the reservation form on the website says",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleEditWebsite)

	huma.Register(api, huma.Operation{
		OperationID: "edit-reservation-price",
		Method:      http.MethodPut,
		Path:        "/reservations/settings/price",
		Summary:     "Change what a visit costs on top of the menu",
		Metadata:    auth.OwnerOnly(),
	}, s.handleEditPrice)

	huma.Register(api, huma.Operation{
		OperationID: "list-closings",
		Method:      http.MethodGet,
		Path:        "/reservations/closings",
		Summary:     "List when the café is closed, from today on",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleClosings)

	huma.Register(api, huma.Operation{
		OperationID: "add-closing",
		Method:      http.MethodPost,
		Path:        "/reservations/closings",
		Summary:     "Close the café for a day, or several in a row",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleAddClosing)

	huma.Register(api, huma.Operation{
		OperationID: "delete-closing",
		Method:      http.MethodDelete,
		Path:        "/reservations/closings/{id}",
		Summary:     "Open the café on those days after all",
		Metadata:    auth.Require(auth.ManageReservationSettings),
	}, s.handleDeleteClosing)
}

type settingsOutput struct {
	Body ReservationSettings
}

func (s *Service) handleSettings(ctx context.Context, _ *struct{}) (*settingsOutput, error) {
	settings, err := getSettings(ctx, s.queries)
	if err != nil {
		return nil, err
	}
	return &settingsOutput{Body: settings}, nil
}

func (s *Service) handleEditSchedule(ctx context.Context, input *struct{ Body ReservationSchedule }) (*struct{}, error) {
	return nil, s.editSchedule(ctx, auth.CurrentUser(ctx), input.Body)
}

func (s *Service) handleEditMessages(ctx context.Context, input *struct{ Body ReservationMessages }) (*struct{}, error) {
	return nil, s.editMessages(ctx, auth.CurrentUser(ctx), input.Body)
}

func (s *Service) handleEditWebsite(ctx context.Context, input *struct{ Body ReservationWebsite }) (*struct{}, error) {
	return nil, s.editWebsite(ctx, auth.CurrentUser(ctx), input.Body)
}

func (s *Service) handleEditPrice(ctx context.Context, input *struct{ Body ReservationPrice }) (*struct{}, error) {
	return nil, s.editPrice(ctx, auth.CurrentUser(ctx), input.Body)
}

type closingsOutput struct {
	Body []Closing
}

func (s *Service) handleClosings(ctx context.Context, _ *struct{}) (*closingsOutput, error) {
	closings, err := s.closings(ctx)
	if err != nil {
		return nil, err
	}
	return &closingsOutput{Body: closings}, nil
}

func (s *Service) handleAddClosing(ctx context.Context, input *struct{ Body ClosingInput }) (*struct{}, error) {
	return nil, s.addClosing(ctx, auth.CurrentUser(ctx), input.Body)
}

type deleteClosingInput struct {
	ID int64 `path:"id"`
}

func (s *Service) handleDeleteClosing(ctx context.Context, input *deleteClosingInput) (*struct{}, error) {
	return nil, s.deleteClosing(ctx, auth.CurrentUser(ctx), input.ID)
}
