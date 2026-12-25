-- name: ListSoldVariants :many
-- How many of each item on the menu a sales file has. What is not on the menu
-- has no recipe.
SELECT i.variant_id::bigint AS variant_id, sum(i.quantity)::bigint AS quantity
FROM sale_items i
WHERE i.sale_id = $1 AND i.variant_id IS NOT NULL
GROUP BY i.variant_id;

-- name: ListReservationVariants :many
-- The items on the menu that a reservation has, one of each.
SELECT v.id AS variant_id, count(*)::bigint AS quantity
FROM reservation_items i
JOIN product_variants v ON v.code = i.code
WHERE i.reservation_id = $1
GROUP BY v.id;

-- name: AddStockUsage :copyfrom
INSERT INTO stock_usage (sale_id, reservation_id, variant_id, ingredient_id, quantity)
VALUES ($1, $2, $3, $4, $5);

-- name: DeleteSaleUsage :exec
DELETE FROM stock_usage
WHERE sale_id = @sale_id::bigint;

-- name: DeleteReservationUsage :exec
DELETE FROM stock_usage
WHERE reservation_id = @reservation_id::bigint;

-- name: LockSalesBetween :many
-- The sales files that count from one day to another. Nobody can replace or
-- cancel them until the transaction is done.
SELECT id
FROM sales
WHERE day BETWEEN @first_day::date AND @last_day::date
    AND cancelled_at IS NULL
ORDER BY id
FOR NO KEY UPDATE;

-- name: LockPaidReservationsBetween :many
-- The reservations paid from one day to another. Nobody can take the payment
-- back until the transaction is done.
WITH span AS (
    SELECT @first_day::date AS first_day, @last_day::date AS last_day
)
SELECT r.id
FROM reservations r, span s
WHERE r.paid_at >= s.first_day::timestamp AT TIME ZONE 'Asia/Jakarta'
    AND r.paid_at < (s.last_day + 1)::timestamp AT TIME ZONE 'Asia/Jakarta'
ORDER BY r.id
FOR NO KEY UPDATE OF r;

-- name: ListCountedUsage :many
-- What the stock is worked out from, per ingredient, day, and sales file or
-- reservation. Leave out the ingredient for all of them.
SELECT
    u.ingredient_id,
    s.day,
    s.id AS source_id,
    false AS reservation,
    sum(u.quantity)::numeric AS quantity
FROM stock_usage u
JOIN sales s ON s.id = u.sale_id
WHERE s.cancelled_at IS NULL
    AND (u.ingredient_id = sqlc.narg('ingredient_id') OR sqlc.narg('ingredient_id') IS NULL)
GROUP BY u.ingredient_id, s.day, s.id
UNION ALL
SELECT
    u.ingredient_id,
    (r.paid_at AT TIME ZONE 'Asia/Jakarta')::date,
    r.id,
    true,
    sum(u.quantity)::numeric
FROM stock_usage u
JOIN reservations r ON r.id = u.reservation_id
WHERE r.paid_at IS NOT NULL
    AND (u.ingredient_id = sqlc.narg('ingredient_id') OR sqlc.narg('ingredient_id') IS NULL)
GROUP BY u.ingredient_id, r.paid_at, r.id;

-- name: ListSoldWithoutUsage :many
-- What was sold from one day to another but took nothing from the stock: it was
-- not on the menu, or had no recipe when it was counted.
WITH span AS (
    SELECT @first_day::date AS first_day, @last_day::date AS last_day
),
sold AS (
    SELECT false AS reservation, i.variant_id, i.code, i.name, i.quantity
    FROM sales s
    JOIN sale_items i ON i.sale_id = s.id
    CROSS JOIN span
    WHERE s.cancelled_at IS NULL
        AND s.day BETWEEN span.first_day AND span.last_day
        AND NOT EXISTS (
            SELECT 1 FROM stock_usage u
            WHERE u.sale_id = s.id AND u.variant_id = i.variant_id
        )
    UNION ALL
    SELECT true, v.id, i.code, i.name, 1
    FROM reservations r
    JOIN reservation_items i ON i.reservation_id = r.id
    LEFT JOIN product_variants v ON v.code = i.code
    CROSS JOIN span
    WHERE r.paid_at >= span.first_day::timestamp AT TIME ZONE 'Asia/Jakarta'
        AND r.paid_at < (span.last_day + 1)::timestamp AT TIME ZONE 'Asia/Jakarta'
        AND NOT EXISTS (
            SELECT 1 FROM stock_usage u
            WHERE u.reservation_id = r.id AND u.variant_id = v.id
        )
)
SELECT
    sold.reservation::bool AS reservation,
    sold.code::text AS code,
    v.id AS variant_id,
    coalesce(
        CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END,
        max(sold.name)
    )::text AS name,
    sum(sold.quantity)::bigint AS quantity,
    (m.variant_id IS NOT NULL)::bool AS has_recipe
FROM sold
LEFT JOIN product_variants v ON v.id = sold.variant_id
LEFT JOIN products p ON p.id = v.product_id
LEFT JOIN menu_recipes m ON m.variant_id = v.id
GROUP BY sold.reservation, sold.code, v.id, v.name, p.name, m.variant_id
ORDER BY sum(sold.quantity) DESC, lower(coalesce(p.name, max(sold.name))), sold.code;
