package reservations

import (
	"context"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

// Customers send requests from the website through the gateway, see
// internal/gateway. These are the only two things that it can do: show which
// days can be booked, and take in a request. Nothing it returns is about
// someone else's reservation.

var (
	errNoDelivery    = apierror.Invalid("delivery", "Untuk sekarang kami belum bisa mengantar.")
	errNoWhatsApp    = apierror.Invalid("whatsapp", "Isi nomor WhatsApp-mu, ya. Kami membalas lewat situ.")
	errNoStory       = apierror.Invalid("story", "Cerita sedikit dulu ya, satu kata juga boleh.")
	errNotBookable   = apierror.Invalid("date", "Tanggal ini tidak bisa dipilih. Pilih tanggal lain, ya.")
	errTimeOver      = apierror.Invalid("time", "Jam ini sudah lewat. Pilih jam lain, ya.")
	errNoTime        = apierror.Invalid("time", "Pilih jamnya dulu ya.")
	errAlreadyBooked = apierror.Invalid("whatsapp", "Nomor ini sudah punya reservasi di tanggal itu. Kalau mau mengubahnya, kabari kami lewat WhatsApp.")
)

// Calendar is what the reservation form on the website needs.
type Calendar struct {
	Days      []CalendarDay `json:"days" doc:"The days that can be chosen, from the first one with a time that has not started yet"`
	Times     []string      `json:"times" doc:"The times of a day, in WIB"`
	Places    int32         `json:"places" doc:"How many reservations a day can have"`
	Delivery  bool          `json:"delivery" doc:"Whether customers can ask for a delivery"`
	ReplyTime string        `json:"replyTime" doc:"When the café answers, to show after a request is sent"`
}

type CalendarDay struct {
	Date   string   `json:"date" format:"date"`
	Status string   `json:"status" enum:"open,full,closed"`
	Times  []string `json:"times" doc:"The times that can still be chosen, in WIB. Empty unless the day is open"`
}

// WebsiteRequest is what a customer sends from the website.
type WebsiteRequest struct {
	Date     string `json:"date" format:"date"`
	Time     string `json:"time" doc:"One of the times of that day in the calendar"`
	Name     string `json:"name" maxLength:"40"`
	WhatsApp string `json:"whatsapp" maxLength:"30" doc:"Written in any way"`
	Delivery bool   `json:"delivery,omitempty" doc:"Only if the calendar says that the café delivers"`
	Address  string `json:"address,omitempty" maxLength:"300" doc:"Where a delivery goes"`
	Story    string `json:"story" maxLength:"500" doc:"How the customer feels"`
}

func (s *Service) calendar(ctx context.Context) (Calendar, error) {
	settings, err := getSettings(ctx, s.queries)
	if err != nil {
		return Calendar{}, err
	}
	bookable := bookableDays(settings.Schedule.Times, int(settings.Website.DaysAhead), time.Now())
	first, err := wib.At(bookable[0].date, "00:00")
	if err != nil {
		return Calendar{}, err
	}
	days, err := listDays(ctx, s.queries, first, len(bookable))
	if err != nil {
		return Calendar{}, err
	}

	calendar := Calendar{
		Days:      make([]CalendarDay, len(days)),
		Times:     settings.Schedule.Times,
		Places:    settings.Schedule.Places,
		Delivery:  settings.Website.Delivery,
		ReplyTime: settings.Website.ReplyTime,
	}
	for i, day := range days {
		// Why the café is closed is only for the staff.
		calendar.Days[i] = CalendarDay{Date: day.Date, Status: "open", Times: bookable[i].times}
		if day.Closed {
			calendar.Days[i].Status, calendar.Days[i].Times = "closed", []string{}
		} else if day.Taken >= day.Places {
			calendar.Days[i].Status, calendar.Days[i].Times = "full", []string{}
		}
	}
	return calendar, nil
}

// request saves what a customer sent. It waits for an answer like any other
// reservation, and takes a place right away.
func (s *Service) request(ctx context.Context, request WebsiteRequest) error {
	settings, err := getSettings(ctx, s.queries)
	if err != nil {
		return err
	}
	if request.Delivery && !settings.Website.Delivery {
		return errNoDelivery
	}
	input, startsAt, err := ReservationInput{
		Date:     request.Date,
		Time:     request.Time,
		Name:     request.Name,
		Delivery: request.Delivery,
		WhatsApp: request.WhatsApp,
		Address:  request.Address,
		Story:    request.Story,
	}.clean()
	if err != nil {
		return err
	}
	// The staff need the number to answer.
	if input.WhatsApp == "" {
		return errNoWhatsApp
	}
	if input.Story == "" {
		return errNoStory
	}

	bookable := bookableDays(settings.Schedule.Times, int(settings.Website.DaysAhead), time.Now())
	day := slices.IndexFunc(bookable, func(day bookableDay) bool { return day.date == input.Date })
	if day < 0 {
		return errNotBookable
	}
	if !slices.Contains(bookable[day].times, input.Time) {
		if slices.Contains(settings.Schedule.Times, input.Time) {
			return errTimeOver
		}
		return errNoTime
	}

	return pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := takePlace(ctx, queries, input.Date); err != nil {
			return err
		}
		// The lock of takePlace also keeps two of these from getting in at once.
		midnight := wib.Midnight(startsAt)
		sameDay, err := find(ctx, queries, dbgen.FindReservationsParams{From: &midnight, Until: new(midnight.AddDate(0, 0, 1))})
		if err != nil {
			return err
		}
		if slices.ContainsFunc(sameDay, func(r Reservation) bool { return r.Editable && r.WhatsApp == input.WhatsApp }) {
			return errAlreadyBooked
		}
		_, err = queries.AddReservation(ctx, dbgen.AddReservationParams{
			StartsAt: startsAt,
			Name:     input.Name,
			Delivery: input.Delivery,
			Whatsapp: input.WhatsApp,
			Address:  input.Address,
			Story:    input.Story,
		})
		return err
	})
}

type bookableDay struct {
	date  string
	times []string
}

// bookableDays returns the days that the website offers at a moment: as many as
// the café allows, from the first one with a time that has not started yet.
func bookableDays(times []string, count int, now time.Time) []bookableDay {
	today := wib.Midnight(now)
	left := []string{}
	for _, clock := range times {
		if startsAt, err := wib.At(wib.Date(today), clock); err == nil && startsAt.After(now) {
			left = append(left, clock)
		}
	}
	if len(left) == 0 {
		today, left = today.AddDate(0, 0, 1), times
	}

	days := make([]bookableDay, count)
	for i := range days {
		days[i] = bookableDay{date: wib.Date(today.AddDate(0, 0, i)), times: times}
	}
	days[0].times = left
	return days
}
