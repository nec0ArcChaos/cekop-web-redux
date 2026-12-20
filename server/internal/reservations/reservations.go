// Package reservations manages the curhat sessions: when a bartender visits a
// customer, how they feel, and what they get to drink because of it.
package reservations

import (
	"context"
	"net/http"

	"github.com/jackc/pgx/v5/pgxpool"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var errNotFound = apierror.New(http.StatusNotFound, "Reservasi ini tidak ditemukan.")

type Service struct {
	db      *pgxpool.Pool
	queries *dbgen.Queries
}

func NewService(db *pgxpool.Pool) *Service {
	return &Service{db: db, queries: dbgen.New(db)}
}

type Reservation struct {
	ID          int64    `json:"id"`
	Version     int32    `json:"version" doc:"Goes up with every change. Send it along to make the next one"`
	Status      Status   `json:"status"`
	Next        []Status `json:"next" doc:"What the status can be changed into. Confirming has a route of its own"`
	Editable    bool     `json:"editable" doc:"Whether something still has to happen. After that, only the status can change"`
	Date        string   `json:"date" format:"date" doc:"The date that the session starts on"`
	Time        string   `json:"time" doc:"When the session starts, such as 19:00, in WIB"`
	End         string   `json:"end" doc:"When the session ends, in WIB. It can be on the next day"`
	Name        string   `json:"name"`
	WhatsApp    string   `json:"whatsapp" doc:"Only digits, starting with the country code. Empty if it is not known"`
	Address     string   `json:"address" doc:"Where the bartender goes"`
	Story       string   `json:"story" doc:"How the customer feels. The menu is chosen because of it"`
	BartenderID int64    `json:"bartenderId,omitempty" doc:"Missing until the reservation is confirmed"`
	Bartender   string   `json:"bartender,omitempty" doc:"Name of the bartender"`
	Menu        string   `json:"menu" doc:"Empty until the reservation is confirmed"`
	Total       int64    `json:"total" doc:"What the customer pays, in rupiah"`
	AddedBy     string   `json:"addedBy,omitempty" doc:"Name of the employee who wrote it down. Missing if it came from the website"`
	Erased      bool     `json:"erased" doc:"Whether the visit is so long ago that the story, number and address are gone"`
}

func (s *Service) list(ctx context.Context, date string) ([]Reservation, error) {
	from, err := wib.At(date, "00:00")
	if err != nil {
		return nil, err
	}
	return find(ctx, s.queries, dbgen.FindReservationsParams{From: &from, Until: new(from.AddDate(0, 0, 1))})
}

func (s *Service) listWaiting(ctx context.Context) ([]Reservation, error) {
	return find(ctx, s.queries, dbgen.FindReservationsParams{Status: new(string(Waiting))})
}

func get(ctx context.Context, queries *dbgen.Queries, id int64) (Reservation, error) {
	found, err := find(ctx, queries, dbgen.FindReservationsParams{ID: &id})
	if err != nil {
		return Reservation{}, err
	}
	if len(found) == 0 {
		return Reservation{}, errNotFound
	}
	return found[0], nil
}

func find(ctx context.Context, queries *dbgen.Queries, filter dbgen.FindReservationsParams) ([]Reservation, error) {
	rows, err := queries.FindReservations(ctx, filter)
	if err != nil {
		return nil, err
	}
	reservations := make([]Reservation, len(rows))
	for i, found := range rows {
		row, status := found.Reservation, Status(found.Reservation.Status)
		reservations[i] = Reservation{
			ID:          row.ID,
			Version:     row.Version,
			Status:      status,
			Next:        status.next(),
			Editable:    status.open(),
			Date:        wib.Date(row.StartsAt),
			Time:        wib.Clock(row.StartsAt),
			End:         wib.Clock(row.EndsAt),
			Name:        row.Name,
			WhatsApp:    row.Whatsapp,
			Address:     row.Address,
			Story:       row.Story,
			BartenderID: valueOf(row.BartenderID),
			Bartender:   valueOf(found.Bartender),
			Menu:        row.Menu,
			Total:       row.Total,
			AddedBy:     valueOf(found.AddedBy),
			Erased:      row.StartsAt.Before(keptSince()),
		}
	}
	return reservations, nil
}

// valueOf returns the zero value for what is null in the database.
func valueOf[T any](pointer *T) T {
	if pointer == nil {
		return *new(T)
	}
	return *pointer
}

// ReservationOptions is what the staff need to answer a request: what the forms
// let them choose from, and what customers get to read. The sessions to choose
// from are in the list of days.
type ReservationOptions struct {
	Bartenders []Bartender         `json:"bartenders" doc:"All employees, because anyone can help out behind the bar"`
	Notice     int32               `json:"notice" doc:"How many hours after a request its session starts, at least. Staff can choose any session, but the form suggests the one that a request would get"`
	Messages   ReservationMessages `json:"messages"`
}

type Bartender struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	Role string `json:"role"`
}

func (s *Service) options(ctx context.Context) (ReservationOptions, error) {
	settings, err := getSettings(ctx, s.queries)
	if err != nil {
		return ReservationOptions{}, err
	}
	bartenders, err := listBartenders(ctx, s.queries)
	return ReservationOptions{
		Bartenders: bartenders,
		Notice:     settings.Schedule.Notice,
		Messages:   settings.Messages,
	}, err
}

func listBartenders(ctx context.Context, queries *dbgen.Queries) ([]Bartender, error) {
	employees, err := queries.ListEmployees(ctx)
	if err != nil {
		return nil, err
	}
	bartenders := []Bartender{}
	for _, employee := range employees {
		if employee.Active {
			bartenders = append(bartenders, Bartender{ID: employee.ID, Name: employee.Name, Role: employee.Role})
		}
	}
	return bartenders, nil
}

// ReservationNews tells an open page whether it has to load something again.
type ReservationNews struct {
	Waiting int64 `json:"waiting" doc:"How many reservations need an answer"`
	Newest  int64 `json:"newest" doc:"Id of the last one of those, leaving out what the user wrote down. 0 if there is none"`
	Version int64 `json:"version" doc:"Goes up with every change to any reservation"`
}

func (s *Service) news(ctx context.Context, user auth.User) (ReservationNews, error) {
	news, err := s.queries.GetReservationNews(ctx, user.ID)
	return ReservationNews(news), err
}
