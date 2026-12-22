package reservations

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"ceritakopi/server/internal/auth"
	"ceritakopi/server/internal/changelog"
	"ceritakopi/server/internal/dbgen"
	"ceritakopi/server/internal/platform/apierror"
	"ceritakopi/server/internal/platform/wib"
)

var (
	errChanged     = apierror.New(http.StatusConflict, "Reservasi ini baru saja diubah orang lain. Cek lagi isinya, lalu ulangi.")
	errClosed      = apierror.New(http.StatusConflict, "Reservasi ini sudah ditutup, jadi tidak bisa diubah.")
	errWrongStatus = apierror.New(http.StatusConflict, "Statusnya tidak bisa diubah jadi itu.")
	errNobodyThere = apierror.New(http.StatusConflict, "Kafe tutup di tanggal ini. Pindahkan sesinya lewat Ubah, atau tolak reservasinya.")
	errPaid        = apierror.New(http.StatusConflict, "Reservasi ini sudah dibayar, jadi menu dan harganya tidak bisa diubah lagi.")
)

// ReservationInput is what someone fills in about a reservation.
type ReservationInput struct {
	Date     string `json:"date" format:"date" doc:"The date that the session starts on"`
	Time     string `json:"time" doc:"When the session starts, in WIB"`
	Name     string `json:"name" maxLength:"100"`
	WhatsApp string `json:"whatsapp" maxLength:"30" doc:"Written in any way, or empty"`
	Address  string `json:"address" maxLength:"300" doc:"Where the bartender goes"`
	Story    string `json:"story" maxLength:"2000"`
}

// clean returns the input as it will be saved, and when the session starts.
func (in ReservationInput) clean() (ReservationInput, time.Time, error) {
	in.Name = plainText(in.Name, false)
	in.Address = plainText(in.Address, true)
	in.Story = plainText(in.Story, true)

	startsAt, err := wib.At(in.Date, in.Time)
	if err != nil {
		return in, startsAt, apierror.Invalid("time", "Pilih sesinya.")
	}
	if in.Name == "" {
		return in, startsAt, apierror.Invalid("name", "Wajib diisi.")
	}
	number, ok := cleanWhatsApp(in.WhatsApp)
	if !ok {
		return in, startsAt, apierror.Invalid("whatsapp", "Cek lagi nomornya, misalnya 0812-3456-7890.")
	}
	in.WhatsApp = number
	if in.Address == "" {
		return in, startsAt, apierror.Invalid("address", "Wajib diisi.")
	}
	return in, startsAt, nil
}

// Preparation is what the staff choose when they confirm a reservation.
type Preparation struct {
	BartenderID int64    `json:"bartenderId"`
	Items       []string `json:"items" maxItems:"30" doc:"The codes of what the customer gets, such as M-0012. One that is no longer on the menu can stay if the reservation already had it"`
}

// The next three change a reservation. The version is the one on the user's
// screen: two people often answer the same request, and the second one has to
// know about the first.

type ReservationEdit struct {
	Version int32 `json:"version"`
	ReservationInput
	Preparation Preparation `json:"preparation,omitempty" doc:"Needed unless the reservation is still waiting"`
}

type ReservationConfirmation struct {
	Version int32 `json:"version"`
	Preparation
}

type ReservationStatusChange struct {
	Version int32  `json:"version"`
	Status  Status `json:"status"`
}

// add saves a reservation that did not come from the website, such as one from a
// chat or a phone call. Staff choose its session, which can also be one that a
// request could no longer get. After that it waits for an answer like any other.
func (s *Service) add(ctx context.Context, by auth.User, input ReservationInput) (Reservation, error) {
	input, startsAt, err := input.clean()
	if err != nil {
		return Reservation{}, err
	}
	if err := checkDate("date", input.Date); err != nil {
		return Reservation{}, err
	}

	var added Reservation
	err = pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		settings, err := getSettings(ctx, queries)
		if err != nil {
			return err
		}
		if err := checkSession(settings.Schedule, input.Date, input.Time); err != nil {
			return err
		}
		if err := takeSession(ctx, queries, startsAt); err != nil {
			return err
		}
		id, err := queries.AddReservation(ctx, dbgen.AddReservationParams{
			StartsAt: startsAt,
			EndsAt:   startsAt.Add(settings.Schedule.length()),
			Name:     input.Name,
			Whatsapp: input.WhatsApp,
			Address:  input.Address,
			Story:    input.Story,
			AddedBy:  &by.ID,
		})
		if err != nil {
			return err
		}
		err = changelog.Add(ctx, queries, changelog.Entry{
			EmployeeID: by.ID,
			Action:     "reservation.added",
			SubjectID:  id,
			Details:    map[string]any{"name": input.Name, "date": input.Date, "time": input.Time},
		})
		if err != nil {
			return err
		}
		added, err = get(ctx, queries, id)
		return err
	})
	return added, err
}

func (s *Service) edit(ctx context.Context, by auth.User, id int64, edit ReservationEdit) (Reservation, error) {
	input, startsAt, err := edit.ReservationInput.clean()
	if err != nil {
		return Reservation{}, err
	}
	return s.change(ctx, id, edit.Version, func(queries *dbgen.Queries, before Reservation) error {
		if !before.Editable {
			return errClosed
		}
		settings, err := getSettings(ctx, queries)
		if err != nil {
			return err
		}
		// A session from before can stay, even if it can no longer be chosen.
		if input.Date != before.Date || input.Time != before.Time {
			if err := checkDate("date", input.Date); err != nil {
				return err
			}
			if err := checkSession(settings.Schedule, input.Date, input.Time); err != nil {
				return err
			}
			if err := takeSession(ctx, queries, startsAt); err != nil {
				return err
			}
		}
		err = queries.EditReservation(ctx, dbgen.EditReservationParams{
			ID:       id,
			StartsAt: startsAt,
			EndsAt:   startsAt.Add(settings.Schedule.length()),
			Name:     input.Name,
			Whatsapp: input.WhatsApp,
			Address:  input.Address,
			Story:    input.Story,
		})
		if err != nil {
			return err
		}
		if before.Status != Waiting {
			if err := savePreparation(ctx, queries, before, edit.Preparation, before.Fee); err != nil {
				return err
			}
		}
		after, err := get(ctx, queries, id)
		if err != nil {
			return err
		}
		return logEdit(ctx, queries, by, before, after)
	})
}

func logEdit(ctx context.Context, queries *dbgen.Queries, by auth.User, before, after Reservation) error {
	changes := changelog.Changed(map[string]changelog.Change{
		"date":      {From: before.Date, To: after.Date},
		"time":      {From: before.Time, To: after.Time},
		"name":      {From: before.Name, To: after.Name},
		"bartender": {From: before.Bartender, To: after.Bartender},
		"menu":      {From: before.Menu, To: after.Menu},
		"price":     {From: before.Price, To: after.Price},
	})
	// The log is never erased, so it only says that these were changed.
	private := map[string]bool{
		"whatsapp": before.WhatsApp != after.WhatsApp,
		"address":  before.Address != after.Address,
		"story":    before.Story != after.Story,
	}
	for field, changed := range private {
		if changed {
			changes[field] = changelog.Change{}
		}
	}
	if len(changes) == 0 {
		return nil
	}
	return changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "reservation.edited",
		SubjectID:  after.ID,
		Details:    map[string]any{"name": after.Name, "changes": changes},
	})
}

func (s *Service) confirm(ctx context.Context, by auth.User, id int64, confirmation ReservationConfirmation) (Reservation, error) {
	return s.change(ctx, id, confirmation.Version, func(queries *dbgen.Queries, before Reservation) error {
		if before.Status != Waiting {
			return errWrongStatus
		}
		// The café may have been closed on that day after the request came in.
		day, err := getDay(ctx, queries, before.Date)
		if err != nil {
			return err
		}
		if day.Closed {
			return errNobodyThere
		}
		settings, err := getSettings(ctx, queries)
		if err != nil {
			return err
		}
		// One that was paid before it was cancelled keeps what was paid for.
		fee := settings.Price.Fee
		if before.Payment != nil {
			fee = before.Fee
		}
		if err := savePreparation(ctx, queries, before, confirmation.Preparation, fee); err != nil {
			return err
		}
		return saveStatus(ctx, queries, by, before, Confirmed)
	})
}

// savePreparation saves who makes the drink, what it will be, and what it costs
// with the fee.
func savePreparation(ctx context.Context, queries *dbgen.Queries, before Reservation, input Preparation, fee int64) error {
	bartenders, err := listBartenders(ctx, queries, true)
	if err != nil {
		return err
	}
	// Someone who has left can stay with what they already had.
	known := input.BartenderID == before.BartenderID && before.BartenderID != 0 ||
		slices.ContainsFunc(bartenders, func(one Bartender) bool { return one.ID == input.BartenderID })
	if !known {
		return apierror.Invalid("bartenderId", "Pilih bartendernya.")
	}
	items, err := chooseItems(ctx, queries, before.Items, input.Items)
	if err != nil {
		return err
	}
	if before.Payment != nil && (!sameItems(before.Items, items) || fee != before.Fee) {
		return errPaid
	}

	var menuPrice int64
	for _, item := range items {
		menuPrice += item.Price
	}
	err = queries.PrepareReservation(ctx, dbgen.PrepareReservationParams{
		ID:          before.ID,
		BartenderID: &input.BartenderID,
		MenuPrice:   menuPrice,
		Fee:         fee,
	})
	if err != nil {
		return err
	}
	if err := queries.DeleteReservationItems(ctx, before.ID); err != nil {
		return err
	}
	rows := make([]dbgen.AddReservationItemsParams, len(items))
	for i, item := range items {
		rows[i] = dbgen.AddReservationItemsParams{
			ReservationID: before.ID,
			Position:      int16(i + 1),
			Code:          item.Code,
			Name:          item.Name,
			Price:         item.Price,
		}
	}
	_, err = queries.AddReservationItems(ctx, rows)
	return err
}

// chooseItems finds what the codes stand for. What the reservation already had
// keeps its name and price, also when the menu has changed since. Everything
// else has to be on the menu now.
func chooseItems(ctx context.Context, queries *dbgen.Queries, before []ReservationItem, codes []string) ([]ReservationItem, error) {
	had := map[string]ReservationItem{}
	for _, item := range before {
		had[item.Code] = item
	}
	chosen := []string{}
	missing := []string{}
	for _, code := range codes {
		code = strings.ToUpper(strings.TrimSpace(code))
		if code == "" || slices.Contains(chosen, code) {
			continue
		}
		chosen = append(chosen, code)
		if _, ok := had[code]; !ok {
			missing = append(missing, code)
		}
	}
	if len(chosen) == 0 {
		return nil, apierror.Invalid("items", "Pilih menunya.")
	}

	offered, err := queries.ListOfferedVariants(ctx, missing)
	if err != nil {
		return nil, err
	}
	for _, variant := range offered {
		had[variant.Code] = ReservationItem{Code: variant.Code, Name: variant.Name, Price: variant.Price}
	}
	items := make([]ReservationItem, len(chosen))
	for i, code := range chosen {
		item, ok := had[code]
		if !ok {
			return nil, apierror.Invalid("items", fmt.Sprintf("%s sudah tidak ada di menu. Pilih yang lain.", code))
		}
		items[i] = item
	}
	return items, nil
}

// sameItems reports whether the customer gets the same, in any order.
func sameItems(before, after []ReservationItem) bool {
	if len(before) != len(after) {
		return false
	}
	for _, item := range after {
		if !slices.Contains(before, item) {
			return false
		}
	}
	return true
}

func (s *Service) setStatus(ctx context.Context, by auth.User, id int64, change ReservationStatusChange) (Reservation, error) {
	return s.change(ctx, id, change.Version, func(queries *dbgen.Queries, before Reservation) error {
		if !slices.Contains(before.Next, change.Status) {
			return errWrongStatus
		}
		// Its session may have gone to someone else since it was declined or cancelled.
		if change.Status == Waiting {
			startsAt, err := wib.At(before.Date, before.Time)
			if err != nil {
				return err
			}
			if err := takeSession(ctx, queries, startsAt); err != nil {
				return err
			}
		}
		return saveStatus(ctx, queries, by, before, change.Status)
	})
}

func saveStatus(ctx context.Context, queries *dbgen.Queries, by auth.User, before Reservation, status Status) error {
	err := queries.SetReservationStatus(ctx, dbgen.SetReservationStatusParams{ID: before.ID, Status: string(status)})
	if err != nil {
		return err
	}
	return changelog.Add(ctx, queries, changelog.Entry{
		EmployeeID: by.ID,
		Action:     "reservation.status_changed",
		SubjectID:  before.ID,
		Details:    map[string]any{"name": before.Name, "from": before.Status, "to": status},
	})
}

// change runs a transaction that gets the reservation as it was before, and
// returns it as it is afterwards. Nobody else can change it until that is done.
func (s *Service) change(ctx context.Context, id int64, version int32, run func(*dbgen.Queries, Reservation) error) (Reservation, error) {
	var after Reservation
	err := pgx.BeginFunc(ctx, s.db, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		if err := queries.LockReservation(ctx, id); err != nil {
			return err
		}
		before, err := get(ctx, queries, id)
		if err != nil {
			return err
		}
		if before.Version != version {
			return errChanged
		}
		if err := run(queries, before); err != nil {
			return err
		}
		after, err = get(ctx, queries, id)
		return err
	})
	return after, err
}
