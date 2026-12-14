package reservations

import (
	"strings"

	"ceritakopi/server/internal/platform/apierror"
)

// ReservationMessages is what customers get to read. The back office fills in
// what is between braces, see
// apps/backoffice/src/features/reservations/messages.ts.
type ReservationMessages struct {
	Visit    string `json:"visit" maxLength:"1000" doc:"When a visit is confirmed. Any message can be empty, and then there is none"`
	Delivery string `json:"delivery" maxLength:"1000" doc:"When a delivery is confirmed"`
	OnTheWay string `json:"onTheWay" maxLength:"1000" doc:"When a delivery leaves the café"`
	Declined string `json:"declined" maxLength:"1000" doc:"When the café declines"`
}

// clean returns the messages as they will be saved. It refuses braces around
// anything else than what can be filled in, because customers would see those.
func (m ReservationMessages) clean() (ReservationMessages, error) {
	for _, message := range []struct {
		field string
		text  *string
		known string
	}{
		{"visit", &m.Visit, "{nama}, {tanggal}, {jam}, {menu}"},
		{"delivery", &m.Delivery, "{nama}, {tanggal}, {jam}, {menu}, {total}"},
		{"onTheWay", &m.OnTheWay, "{nama}, {tanggal}, {jam}, {menu}, {total}"},
		{"declined", &m.Declined, "{nama}, {tanggal}, {jam}"}, // nothing has been chosen yet
	} {
		*message.text = strings.TrimSpace(*message.text)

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
