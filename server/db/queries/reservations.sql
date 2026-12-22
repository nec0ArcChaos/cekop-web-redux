-- name: FindReservations :many
-- Leave out a filter to find them all.
SELECT
    sqlc.embed(r),
    b.name AS bartender,
    a.name AS added_by,
    o.name AS price_set_by_name,
    p.name AS paid_by_name
FROM reservations r
LEFT JOIN bartenders b ON b.id = r.bartender_id
LEFT JOIN employees a ON a.id = r.added_by
LEFT JOIN employees o ON o.id = r.price_set_by
LEFT JOIN employees p ON p.id = r.paid_by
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

-- name: ListReservationItems :many
SELECT *
FROM reservation_items
WHERE reservation_id = ANY(@reservation_ids::bigint[])
ORDER BY reservation_id, position;

-- name: PrepareReservation :exec
-- A price that an owner set stays as long as the menu and the fee cost the same.
-- Otherwise it is the two of them together again.
UPDATE reservations
SET
    bartender_id = $2,
    price = CASE
        WHEN price_set_by IS NOT NULL AND menu_price = $3 AND fee = $4 THEN price
        ELSE $3 + $4
    END,
    price_set_by = CASE WHEN menu_price = $3 AND fee = $4 THEN price_set_by END,
    menu_price = $3,
    fee = $4,
    version = version + 1
WHERE id = $1;

-- name: DeleteReservationItems :exec
DELETE FROM reservation_items
WHERE reservation_id = $1;

-- name: AddReservationItems :copyfrom
INSERT INTO reservation_items (reservation_id, position, code, name, price)
VALUES ($1, $2, $3, $4, $5);

-- name: ListOfferedVariants :many
-- What can be chosen from the menu now. The name tells the variants of a
-- product apart, as the back office shows it.
SELECT
    v.code,
    (CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END)::text AS name,
    v.price
FROM product_variants v
JOIN products p ON p.id = v.product_id
WHERE v.active AND p.active AND v.code = ANY(@codes::text[]);

-- name: SetReservationPrice :exec
UPDATE reservations
SET price = @price, price_set_by = @price_set_by, version = version + 1
WHERE id = @id;

-- name: SetReservationPayment :exec
-- Leave out all three when the payment was written down by mistake.
UPDATE reservations
SET
    paid_at = sqlc.narg('paid_at'),
    paid_by = sqlc.narg('paid_by'),
    payment = sqlc.narg('payment'),
    version = version + 1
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

-- name: ListBartenders :many
SELECT * FROM bartenders
ORDER BY NOT active, lower(name), id;

-- name: GetBartender :one
SELECT * FROM bartenders
WHERE id = $1
FOR NO KEY UPDATE;

-- name: IsBartenderNameTaken :one
-- Two who are both working cannot have the same name, or nobody knows who is
-- meant.
SELECT EXISTS (
    SELECT 1 FROM bartenders
    WHERE active AND lower(name) = lower(@name) AND id <> @id
);

-- name: AddBartender :one
INSERT INTO bartenders (name)
VALUES ($1)
RETURNING id;

-- name: EditBartender :exec
UPDATE bartenders
SET name = $2, active = $3
WHERE id = $1;
