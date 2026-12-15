-- +goose Up
-- What the reservation form on the website offers, see
-- internal/reservations/website.go.
ALTER TABLE reservation_settings
    -- Counted from the first day with a time that has not started yet.
    ADD COLUMN days_ahead      integer NOT NULL DEFAULT 14 CHECK (days_ahead BETWEEN 1 AND 60),
    ADD COLUMN offers_delivery boolean NOT NULL DEFAULT false,
    -- What customers read after sending a request.
    ADD COLUMN reply_time      text    NOT NULL DEFAULT 'Kami balas di jam buka.';
