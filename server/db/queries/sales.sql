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
    coalesce(t.qris, 0)::bigint AS qris,
    coalesce(t.manual, false)::bool AS manual
FROM generate_series(@from_day::date, @until_day::date, interval '1 day') AS d (day)
LEFT JOIN day_totals t ON t.day = d.day
ORDER BY d.day;

-- name: FindSales :many
-- What was recorded for a day, also if it was cancelled.
SELECT
    sqlc.embed(s),
    e.name AS saved_by,
    c.name AS cancelled_by,
    k.code AS key_code,
    k.name AS key_name
FROM sales s
JOIN employees e ON e.id = s.saved_by
LEFT JOIN employees c ON c.id = s.cancelled_by
LEFT JOIN cashier_keys k ON k.id = s.cashier_key_id
WHERE s.day = $1
ORDER BY s.id;

-- name: ListSaleItems :many
-- What all of those contain, the most popular first.
SELECT i.*
FROM sale_items i
JOIN sales s ON s.id = i.sale_id
WHERE s.day = $1
ORDER BY i.quantity DESC, lower(i.name), i.code, i.price;

-- name: LockSalesDay :exec
-- Others who change the same day wait until the transaction is done.
SELECT pg_advisory_xact_lock(hashtextextended('sales ' || @date::text, 0));

-- name: ListVariantsByCode :many
-- Also finds what is no longer on the menu, because it can have been sold before
-- that.
SELECT
    v.id,
    v.code,
    (CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END)::text AS name
FROM product_variants v
JOIN products p ON p.id = v.product_id
WHERE v.code = ANY(@codes::text[]);

-- name: AddSale :one
INSERT INTO sales (
    day, saved_by, version, cashier_key_id, signature, orders, discount, cash,
    qris, cancelled_orders, cancelled_total, opening_cash, closing_cash
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
RETURNING id;

-- name: CancelSale :exec
UPDATE sales
SET
    cancelled_by = @cancelled_by::bigint,
    cancelled_at = now(),
    cancel_reason = @reason::text,
    version = version + 1
WHERE id = @id;

-- name: AddSaleItems :copyfrom
INSERT INTO sale_items (sale_id, variant_id, code, name, quantity, price)
VALUES ($1, $2, $3, $4, $5, $6);

-- name: ListItemTotals :many
-- How many of each were sold from one day to another, the most first. Items on
-- the menu have the name they have now, the others the one from the file.
SELECT
    i.code,
    v.id AS variant_id,
    coalesce(c.name, '')::text AS category,
    coalesce(
        CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END,
        max(i.name)
    )::text AS name,
    sum(i.quantity)::bigint AS quantity,
    sum(i.quantity * i.price)::bigint AS total
FROM sold_items i
LEFT JOIN product_variants v ON v.id = i.variant_id
LEFT JOIN products p ON p.id = v.product_id
LEFT JOIN categories c ON c.id = p.category_id
WHERE i.day BETWEEN @from_day AND @until_day
GROUP BY i.code, v.id, c.name, p.name, v.name
ORDER BY quantity DESC, total DESC, lower(coalesce(p.name, max(i.name))), i.code;

-- name: FindFirstSalesDay :one
-- The first day that has sales, which is when the records start.
SELECT day
FROM day_totals
ORDER BY day
LIMIT 1;
