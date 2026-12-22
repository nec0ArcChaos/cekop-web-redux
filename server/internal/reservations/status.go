package reservations

import "github.com/danielgtaylor/huma/v2"

// Status is how far a reservation is.
type Status string

const (
	Waiting   Status = "waiting" // for an answer
	Confirmed Status = "confirmed"
	OnTheWay  Status = "on_the_way" // the bartender left for the customer's address
	Done      Status = "done"
	NoShow    Status = "no_show"   // the bartender could not find the customer
	Declined  Status = "declined"  // by the café
	Cancelled Status = "cancelled" // by the customer, mostly
)

// open reports whether something still has to happen.
func (s Status) open() bool { return s == Waiting || s == Confirmed || s == OnTheWay }

// next returns what the status can be changed into, the most likely one first.
// Staff can also take a step back, because a wrong button is easily pressed.
// Confirming is not here: that takes a bartender and a menu as well.
func (s Status) next() []Status {
	switch s {
	case Waiting:
		return []Status{Declined, Cancelled}
	case Confirmed:
		return []Status{OnTheWay, Done, NoShow, Cancelled}
	case OnTheWay:
		return []Status{Done, NoShow, Cancelled, Confirmed}
	case Done, NoShow:
		return []Status{Confirmed}
	case Declined, Cancelled:
		return []Status{Waiting}
	}
	return []Status{}
}

// Schema makes the names known to the apps.
func (Status) Schema(huma.Registry) *huma.Schema {
	schema := &huma.Schema{Type: huma.TypeString}
	for _, status := range []Status{Waiting, Confirmed, OnTheWay, Done, NoShow, Declined, Cancelled} {
		schema.Enum = append(schema.Enum, string(status))
	}
	return schema
}

// payable reports whether the customer can pay: from the confirmation on, unless
// the visit did not happen.
func (s Status) payable() bool { return s == Confirmed || s == OnTheWay || s == Done }
