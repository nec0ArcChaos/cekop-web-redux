-- name: GetReservationSettings :one
SELECT * FROM reservation_settings;

-- name: LockReservationSettings :one
SELECT * FROM reservation_settings
FOR NO KEY UPDATE;

-- name: EditReservationSchedule :exec
UPDATE reservation_settings
SET times = $1, places = $2;

-- name: EditReservationMessages :exec
UPDATE reservation_settings
SET
    visit_message = $1,
    delivery_message = $2,
    on_the_way_message = $3,
    declined_message = $4;

-- name: EditReservationWebsite :exec
UPDATE reservation_settings
SET days_ahead = $1, offers_delivery = $2, reply_time = $3;

-- name: ListClosings :many
-- Finds the ones that have at least one day from the first date until the last.
-- Leave out the last date to find everything after the first.
SELECT * FROM closings
WHERE last_day >= @from_day
    AND (first_day <= sqlc.narg('until_day') OR sqlc.narg('until_day') IS NULL)
ORDER BY first_day, id;

-- name: AddClosing :one
INSERT INTO closings (first_day, last_day, reason)
VALUES ($1, $2, $3)
RETURNING id;

-- name: DeleteClosing :one
DELETE FROM closings
WHERE id = $1
RETURNING *;
