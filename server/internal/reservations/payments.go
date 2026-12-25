package reservations

import (
	"context"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/stock"
)

var (
	errNotPayable = apierror.New(http.StatusConflict, "Konfirmasi dulu reservasinya. Harga dan pembayaran baru bisa diatur setelah itu.")
	errNotPaid    = apierror.New(http.StatusConflict, "Reservasi ini belum dibayar.")
)

// PaymentMethod is how the customer paid. Bartenders take cash with them, and
// the café checks transfers itself.
type PaymentMethod string

const (
	Cash     PaymentMethod = "cash"
	Transfer PaymentMethod = "transfer"
)

func (PaymentMethod) Schema(huma.Registry) *huma.Schema {
	return &huma.Schema{Type: huma.TypeString, Enum: []any{string(Cash), string(Transfer)}}
}

type Payment struct {
	Method PaymentMethod `json:"method"`
	At     time.Time     `json:"at" doc:"When it was written down"`
	By     string        `json:"by" doc:"Name of the employee who wrote it down"`
}

func paymentOf(row dbgen.Reservation, by *string) *Payment {
	if row.PaidAt == nil || row.Payment == nil {
		return nil
	}
	return &Payment{Method: PaymentMethod(*row.Payment), At: *row.PaidAt, By: valueOf(by)}
}

type ReservationPriceChange struct {
	Version int32 `json:"version"`
	Price   int64 `json:"price" minimum:"0" maximum:"100000000" doc:"In rupiah. The menu and the fee together make it automatic again"`
}

type ReservationPayment struct {
	Version int32         `json:"version"`
	Method  PaymentMethod `json:"method"`
}

// setPrice is for owners, who may give a customer another price than the menu
// and the fee together. Changing the menu afterwards makes it automatic again.
func (s *Service) setPrice(ctx context.Context, by auth.User, id int64, change ReservationPriceChange) (Reservation, error) {
	return s.change(ctx, id, change.Version, func(queries *dbgen.Queries, before Reservation) error {
		if before.Payment != nil {
			return errPaid
		}
		if !before.Payable {
			return errNotPayable
		}
		if change.Price == before.Price {
			return nil
		}
		var setBy *int64
		if change.Price != before.MenuPrice+before.Fee {
			setBy = &by.ID
		}
		err := queries.SetReservationPrice(ctx, dbgen.SetReservationPriceParams{ID: id, Price: change.Price, PriceSetBy: setBy})
		if err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "reservation.price_changed",
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name, "from": before.Price, "to": change.Price},
		})
	})
}

// pay writes down that the customer paid the price. After that, the menu and the
// price stay as they are, and what the menu takes comes out of the stock.
func (s *Service) pay(ctx context.Context, by auth.User, id int64, payment ReservationPayment) (Reservation, error) {
	return s.change(ctx, id, payment.Version, func(queries *dbgen.Queries, before Reservation) error {
		if before.Payment != nil {
			return errChanged
		}
		if !before.Payable {
			return errNotPayable
		}
		err := queries.SetReservationPayment(ctx, dbgen.SetReservationPaymentParams{
			ID:      id,
			PaidAt:  new(time.Now()),
			PaidBy:  &by.ID,
			Payment: new(string(payment.Method)),
		})
		if err != nil {
			return err
		}
		if err := stock.UseForReservation(ctx, queries, id); err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "reservation.paid",
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name, "price": before.Price, "method": payment.Method},
		})
	})
}

// cancelPayment is for owners, when a payment was written down by mistake or
// the money went back to the customer. What the menu took goes back into the
// stock.
func (s *Service) cancelPayment(ctx context.Context, by auth.User, id int64, version int32) (Reservation, error) {
	return s.change(ctx, id, version, func(queries *dbgen.Queries, before Reservation) error {
		if before.Payment == nil {
			return errNotPaid
		}
		err := queries.SetReservationPayment(ctx, dbgen.SetReservationPaymentParams{ID: id})
		if err != nil {
			return err
		}
		if err := stock.ReturnReservation(ctx, queries, id); err != nil {
			return err
		}
		return changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "reservation.payment_cancelled",
			SubjectID:  id,
			Details:    map[string]any{"name": before.Name, "price": before.Price, "method": before.Payment.Method},
		})
	})
}

func (s *Service) registerPayments(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "set-reservation-price",
		Method:      http.MethodPut,
		Path:        "/reservations/{id}/price",
		Summary:     "Give the customer another price than the menu and the fee together",
		Metadata:    auth.OwnerOnly(),
	}, s.handleSetPrice)

	huma.Register(api, huma.Operation{
		OperationID: "pay-reservation",
		Method:      http.MethodPut,
		Path:        "/reservations/{id}/payment",
		Summary:     "Write down that the customer paid",
		Metadata:    auth.Require(auth.ManageReservations),
	}, s.handlePay)

	huma.Register(api, huma.Operation{
		OperationID: "cancel-reservation-payment",
		Method:      http.MethodPut,
		Path:        "/reservations/{id}/payment/cancellation",
		Summary:     "Take back a payment that was written down by mistake",
		Metadata:    auth.OwnerOnly(),
	}, s.handleCancelPayment)
}

type setPriceInput struct {
	ID   int64 `path:"id"`
	Body ReservationPriceChange
}

func (s *Service) handleSetPrice(ctx context.Context, input *setPriceInput) (*output, error) {
	return respond(s.setPrice(ctx, auth.CurrentUser(ctx), input.ID, input.Body))
}

type payInput struct {
	ID   int64 `path:"id"`
	Body ReservationPayment
}

func (s *Service) handlePay(ctx context.Context, input *payInput) (*output, error) {
	return respond(s.pay(ctx, auth.CurrentUser(ctx), input.ID, input.Body))
}

type ReservationPaymentCancellation struct {
	Version int32 `json:"version"`
}

type cancelPaymentInput struct {
	ID   int64 `path:"id"`
	Body ReservationPaymentCancellation
}

func (s *Service) handleCancelPayment(ctx context.Context, input *cancelPaymentInput) (*output, error) {
	return respond(s.cancelPayment(ctx, auth.CurrentUser(ctx), input.ID, input.Body.Version))
}
