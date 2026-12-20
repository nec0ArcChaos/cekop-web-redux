package reservations

import (
	"context"
	"log/slog"
	"time"

	"ceritakopi/server/internal/platform/wib"
)

// Customers tell us how they feel, which is nobody's business later on. Their
// stories, numbers and addresses are erased this many days after the visit.
const daysKept = 30

// keptSince returns from when on a reservation still has those details.
func keptSince() time.Time { return wib.Midnight(time.Now()).AddDate(0, 0, -daysKept) }

// Erase removes the details of old reservations.
func (s *Service) Erase(ctx context.Context) error {
	erased, err := s.queries.EraseReservationDetails(ctx, keptSince())
	if erased > 0 {
		slog.Info("old stories erased", "reservations", erased)
	}
	return err
}
