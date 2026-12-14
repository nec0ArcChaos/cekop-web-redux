-- name: FindReservations :many
-- Leave out a filter to find them all.
SELECT
    sqlc.embed(r),
    b.name AS bartender,
    a.name AS added_by
FROM reservations r
LEFT JOIN employees b ON b.id = r.bartender_id
LEFT JOIN employees a ON a.id = r.added_by
WHERE (r.id = sqlc.narg('id') OR sqlc.narg('id') IS NULL)
    AND (r.status = sqlc.narg('status') OR sqlc.narg('status') IS NULL)
    AND (r.starts_at >= sqlc.narg('from') OR sqlc.narg('from') IS NULL)
    AND (r.starts_at < sqlc.narg('until') OR sqlc.narg('until') IS NULL)
ORDER BY r.starts_at, r.id;

-- name: ListPlacesTaken :many
-- Has one row for every place that is taken.
SELECT starts_at
FROM reservations
WHERE takes_place AND starts_at >= @from_moment AND starts_at < @until_moment;

-- name: LockReservationDay :exec
-- Others who want a place on this date wait until the transaction is done.
SELECT pg_advisory_xact_lock(hashtextextended('reservations ' || @date::text, 0));

-- name: LockReservation :exec
SELECT 1
FROM reservations
WHERE id = $1
FOR NO KEY UPDATE;

-- name: AddReservation :one
INSERT INTO reservations (starts_at, name, delivery, whatsapp, address, story, added_by)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING id;

-- name: EditReservation :exec
UPDATE reservations
SET
    starts_at = $2,
    name = $3,
    delivery = $4,
    whatsapp = $5,
    address = $6,
    story = $7,
    version = version + 1
WHERE id = $1;

-- name: PrepareReservation :exec
UPDATE reservations
SET bartender_id = @bartender_id::bigint, menu = @menu, total = @total, version = version + 1
WHERE id = @id;

-- name: SetReservationStatus :exec
UPDATE reservations
SET status = $2, version = version + 1
WHERE id = $1;

-- name: GetReservationNews :one
-- The newest one is the last that still needs an answer, unless the user wrote
-- it down. The version goes up with every change to any reservation.
SELECT
    count(*) FILTER (WHERE status = 'waiting') AS waiting,
    coalesce(max(id) FILTER (
        WHERE status = 'waiting' AND added_by IS DISTINCT FROM @user_id::bigint
    ), 0)::bigint AS newest,
    coalesce(sum(version), 0)::bigint AS version
FROM reservations;

-- name: EraseReservationDetails :execrows
UPDATE reservations
SET whatsapp = '', address = '', story = ''
WHERE starts_at < $1 AND (whatsapp <> '' OR address <> '' OR story <> '');
