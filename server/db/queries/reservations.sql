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
    AND (r.whatsapp = sqlc.narg('whatsapp') OR sqlc.narg('whatsapp') IS NULL)
    AND (r.starts_at >= sqlc.narg('from') OR sqlc.narg('from') IS NULL)
    AND (r.starts_at < sqlc.narg('until') OR sqlc.narg('until') IS NULL)
ORDER BY r.starts_at, r.id;

-- name: ListTakenSessions :many
-- Has one row for every reservation that takes its session.
SELECT starts_at
FROM reservations
WHERE takes_place AND starts_at >= @from_moment AND starts_at < @until_moment;

-- name: IsSessionTaken :one
SELECT EXISTS (SELECT 1 FROM reservations WHERE takes_place AND starts_at = $1);

-- name: LockSessions :exec
-- Others who want a session wait until the transaction is done, so that the
-- first one to ask gets it.
SELECT pg_advisory_xact_lock(hashtextextended('reservation sessions', 0));

-- name: LockReservation :exec
SELECT 1
FROM reservations
WHERE id = $1
FOR NO KEY UPDATE;

-- name: AddReservation :one
INSERT INTO reservations (starts_at, ends_at, name, whatsapp, address, story, added_by)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING id;

-- name: EditReservation :exec
UPDATE reservations
SET
    -- One that stays at its time keeps its length, even if sessions are longer
    -- or shorter by now.
    ends_at = CASE WHEN starts_at = @starts_at THEN ends_at ELSE @ends_at END,
    starts_at = @starts_at,
    name = @name,
    whatsapp = @whatsapp,
    address = @address,
    story = @story,
    version = version + 1
WHERE id = @id;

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
