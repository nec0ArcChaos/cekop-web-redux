package reservations

import (
	"strings"

	"ceritakopi/server/internal/platform/apierror"
)

// ReservationMessages is what customers get to read. The back office fills in
// what is between braces, see
// apps/backoffice/src/features/reservations/messages.ts.
type ReservationMessages struct {
	Confirmed string `json:"confirmed" maxLength:"1000" doc:"When a reservation is confirmed. Any message can be empty, and then there is none"`
	OnTheWay  string `json:"onTheWay" maxLength:"1000" doc:"When the bartender leaves for the customer's address"`
	Declined  string `json:"declined" maxLength:"1000" doc:"When the café declines"`
}

// What a reservation that has been confirmed can fill in.
const knownDetails = "{nama}, {nomor}, {alamat}, {cerita}, {tanggal}, {jam}, {menu}, {harga}"

// clean returns the messages as they will be saved. It refuses braces around
// anything else than what can be filled in, because customers would see those.
func (m ReservationMessages) clean() (ReservationMessages, error) {
	for _, message := range []struct {
		field string
		text  *string
		known string
	}{
		{"confirmed", &m.Confirmed, knownDetails},
		{"onTheWay", &m.OnTheWay, knownDetails},
		{"declined", &m.Declined, "{nama}, {tanggal}, {jam}"}, // nothing has been chosen yet
	} {
		*message.text = plainText(*message.text, true)

		var empty []string
		for _, placeholder := range strings.Split(message.known, ", ") {
			empty = append(empty, placeholder, "")
		}
		rest := strings.NewReplacer(empty...).Replace(*message.text)
		if strings.ContainsAny(rest, "{}") {
			return m, apierror.Invalid(message.field, "Yang bisa diisi otomatis di sini hanya "+message.known+".")
		}
	}
	return m, nil
}
