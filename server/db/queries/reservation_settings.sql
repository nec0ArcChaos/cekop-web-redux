-- name: GetReservationSettings :one
SELECT * FROM reservation_settings;

-- name: LockReservationSettings :one
SELECT * FROM reservation_settings
FOR NO KEY UPDATE;

-- name: EditReservationSchedule :exec
UPDATE reservation_settings
SET weekdays = $1, times = $2, session_hours = $3, notice_hours = $4, days_ahead = $5;

-- name: EditReservationMessages :exec
UPDATE reservation_settings
SET
    confirmed_message = $1,
    on_the_way_message = $2,
    declined_message = $3;

-- name: EditReservationWebsite :exec
UPDATE reservation_settings
SET reply_time = $1;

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

-- name: EditReservationFee :exec
UPDATE reservation_settings
SET fee = $1;
