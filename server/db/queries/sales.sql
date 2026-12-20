-- name: ListDayTotals :many
-- Has a row for every day, also if nothing is known about it.
SELECT
    d.day::date AS day,
    (t.day IS NOT NULL)::bool AS recorded,
    EXISTS (
        SELECT 1 FROM closings c
        WHERE d.day BETWEEN c.first_day AND c.last_day
    ) AS closed,
    coalesce((
        SELECT sum(i.quantity) FROM sold_items i
        WHERE i.day = d.day
    ), 0)::bigint AS quantity,
    coalesce(t.total, 0)::bigint AS total,
    coalesce(t.discount, 0)::bigint AS discount,
    coalesce(t.cash, 0)::bigint AS cash,
    coalesce(t.qris, 0)::bigint AS qris
FROM generate_series(@from_day::date, @until_day::date, interval '1 day') AS d (day)
LEFT JOIN day_totals t ON t.day = d.day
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

-- name: ListItemTotals :many
-- How many of each were sold from one day to another, the most first.
SELECT
    v.id AS variant_id,
    c.name AS category,
    p.name AS product,
    v.name AS variant,
    sum(i.quantity)::bigint AS quantity,
    sum(i.quantity * i.price)::bigint AS total
FROM sold_items i
JOIN product_variants v ON v.id = i.variant_id
JOIN products p ON p.id = v.product_id
JOIN categories c ON c.id = p.category_id
WHERE i.day BETWEEN @from_day AND @until_day
GROUP BY v.id, c.name, p.name, v.name
ORDER BY quantity DESC, total DESC, lower(p.name), v.id;

-- name: FindFirstSalesDay :one
-- The first day with an order or a count, which is when the records start.
SELECT day
FROM day_totals
ORDER BY day
LIMIT 1;
