package reservations

import (
	"context"
	"net/http"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
)

// Customers send requests from the website through the gateway, see
// internal/gateway. These are the only two things that it can do: say whether a
// session can still be had, and take in a request. Nothing it returns is about
// someone else's reservation, and customers only learn their session when the
// café confirms it.

var (
	errNoName        = apierror.Invalid("name", "Isi namamu dulu ya.")
	errNoWhatsApp    = apierror.Invalid("whatsapp", "Isi nomor WhatsApp-mu, ya. Kami membalas lewat situ.")
	errWrongWhatsApp = apierror.Invalid("whatsapp", "Cek lagi nomornya, misalnya 0812-3456-7890.")
	errNoAddress     = apierror.Invalid("address", "Tulis alamatnya dulu ya.")
	errNoStory       = apierror.Invalid("story", "Cerita sedikit dulu ya, satu kata juga boleh.")
	errAlreadyBooked = apierror.Invalid("whatsapp", "Nomor ini sudah punya reservasi yang belum selesai. Kalau mau mengubahnya, kabari kami lewat WhatsApp.")
	errNoSession     = apierror.New(http.StatusUnprocessableEntity, "Maaf, semua sesi untuk sekarang sudah terisi. Coba lagi beberapa hari lagi, ya.")
)

// Availability is what the reservation form on the website needs.
type Availability struct {
	Open      bool     `json:"open" doc:"Whether a request can still get a session"`
	Weekdays  []int32  `json:"weekdays" doc:"The days with sessions: 0 is Sunday and 6 is Saturday"`
	Times     []string `json:"times" doc:"When the sessions start, in WIB"`
	Hours     int32    `json:"hours" doc:"How long a session lasts"`
	ReplyTime string   `json:"replyTime" doc:"When the café answers, to show after a request is sent"`
}

// WebsiteRequest is what a customer sends from the website.
type WebsiteRequest struct {
	Name     string `json:"name" maxLength:"40"`
	WhatsApp string `json:"whatsapp" maxLength:"30" doc:"Written in any way"`
	Address  string `json:"address" maxLength:"300" doc:"Where the bartender goes"`
	Story    string `json:"story" maxLength:"500" doc:"How the customer feels"`
}

// clean returns the request as it will be saved. Everything is needed: the staff
// answer through the number, and the bartender goes to the address.
func (request WebsiteRequest) clean() (WebsiteRequest, error) {
	request.Name = plainText(request.Name, false)
	request.Address = plainText(request.Address, true)
	request.Story = plainText(request.Story, true)
	if request.Name == "" {
		return request, errNoName
	}
	if plainText(request.WhatsApp, false) == "" {
		return request, errNoWhatsApp
	}
	number, ok := cleanWhatsApp(request.WhatsApp)
	if !ok {
		return request, errWrongWhatsApp
	}
	request.WhatsApp = number
	if request.Address == "" {
		return request, errNoAddress
	}
	if request.Story == "" {
		return request, errNoStory
	}
	return request, nil
}

func (s *Service) availability(ctx context.Context) (Availability, error) {
	settings, err := getSettings(ctx, s.queries)
	if err != nil {
		return Availability{}, err
	}
	_, open, err := firstFreeSession(ctx, s.queries, settings.Schedule, time.Now())
	return Availability{
		Open:      open,
		Weekdays:  settings.Schedule.Weekdays,
		Times:     settings.Schedule.Times,
		Hours:     settings.Schedule.Hours,
		ReplyTime: settings.Website.ReplyTime,
	}, err
}

// request saves what a customer sent, with the first session that is still
// free. It waits for an answer like any other reservation.
func (s *Service) request(ctx context.Context, request WebsiteRequest) error {
	request, err := request.clean()
	if err != nil {
		return err
	}
	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		// Whoever gets the lock first gets the first session. It also keeps two
		// requests from one number from getting in at once.
		if err := queries.LockSessions(ctx); err != nil {
			return err
		}
		same, err := find(ctx, queries, dbgen.FindReservationsParams{Whatsapp: &request.WhatsApp})
		if err != nil {
			return err
		}
		if slices.ContainsFunc(same, func(r Reservation) bool { return r.Editable }) {
			return errAlreadyBooked
		}

		settings, err := getSettings(ctx, queries)
		if err != nil {
			return err
		}
		startsAt, ok, err := firstFreeSession(ctx, queries, settings.Schedule, time.Now())
		if err != nil {
			return err
		}
		if !ok {
			return errNoSession
		}
		_, err = queries.AddReservation(ctx, dbgen.AddReservationParams{
			StartsAt: startsAt,
			EndsAt:   startsAt.Add(settings.Schedule.length()),
			Name:     request.Name,
			Whatsapp: request.WhatsApp,
			Address:  request.Address,
			Story:    request.Story,
		})
		return err
	})
}
