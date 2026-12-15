-- name: ListDayTotals :many
-- Has a row for every day, also if nobody has recorded what was sold.
SELECT
    d.day::date AS day,
    (s.id IS NOT NULL)::bool AS recorded,
    EXISTS (
        SELECT 1 FROM closings c
        WHERE d.day BETWEEN c.first_day AND c.last_day
    ) AS closed,
    coalesce(sum(i.quantity), 0)::bigint AS quantity,
    coalesce(sum(i.quantity * i.price), 0)::bigint AS total
FROM generate_series(@from_day::date, @until_day::date, interval '1 day') AS d (day)
LEFT JOIN sales s ON s.day = d.day AND s.cancelled_at IS NULL
LEFT JOIN sale_items i ON i.sale_id = s.id
GROUP BY d.day, s.id
ORDER BY d.day;

-- name: FindSales :many
-- What was recorded for a day, also if it was cancelled.
SELECT
    sqlc.embed(s),
    e.name AS saved_by,
    c.name AS cancelled_by
FROM sales s
JOIN employees e ON e.id = s.saved_by
LEFT JOIN employees c ON c.id = s.cancelled_by
WHERE s.day = $1
ORDER BY s.id;

-- name: ListSaleItems :many
-- What all of those contain, the most popular first.
SELECT
    sqlc.embed(i),
    p.name AS product,
    v.name AS variant
FROM sale_items i
JOIN sales s ON s.id = i.sale_id
JOIN product_variants v ON v.id = i.variant_id
JOIN products p ON p.id = v.product_id
WHERE s.day = $1
ORDER BY i.quantity DESC, lower(p.name), v.id;

-- name: LockSalesDay :exec
-- Others who change the same day wait until the transaction is done.
SELECT pg_advisory_xact_lock(hashtextextended('sales ' || @date::text, 0));

-- name: ListPrices :many
-- Also finds what is no longer on the menu, because it can have been sold before
-- that.
SELECT
    v.id,
    p.name AS product,
    v.name AS variant,
    v.price
FROM product_variants v
JOIN products p ON p.id = v.product_id
WHERE v.id = ANY(@ids::bigint[]);

-- name: AddSale :one
INSERT INTO sales (day, saved_by, version)
VALUES ($1, $2, $3)
RETURNING id;

-- name: EditSale :exec
UPDATE sales
SET saved_by = $2, saved_at = now(), version = version + 1
WHERE id = $1;

-- name: CancelSale :exec
UPDATE sales
SET
    cancelled_by = @cancelled_by::bigint,
    cancelled_at = now(),
    cancel_reason = @reason::text,
    version = version + 1
WHERE id = @id;

-- name: DeleteSaleItems :exec
DELETE FROM sale_items
WHERE sale_id = $1;

-- name: AddSaleItems :copyfrom
INSERT INTO sale_items (sale_id, variant_id, quantity, price)
VALUES ($1, $2, $3, $4);
