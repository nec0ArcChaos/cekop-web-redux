-- +goose Up
-- A day can have orders from the POS and also a count by hand. Then only the
-- orders count, because the count would be the same sales again.

-- What was sold each day, and at which price.
CREATE VIEW sold_items AS
SELECT o.day, i.variant_id, i.quantity, i.price
FROM orders o
JOIN order_items i ON i.order_id = o.id
UNION ALL
SELECT s.day, i.variant_id, i.quantity, i.price
FROM sales s
JOIN sale_items i ON i.sale_id = s.id
WHERE s.cancelled_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.day = s.day);

-- What came in on each day, in rupiah. Only the POS knows how customers paid and
-- which discount they got.
CREATE VIEW day_totals AS
SELECT
    day,
    sum(total)::bigint AS total,
    sum(discount)::bigint AS discount,
    coalesce(sum(total) FILTER (WHERE payment = 'cash'), 0)::bigint AS cash,
    coalesce(sum(total) FILTER (WHERE payment = 'qris'), 0)::bigint AS qris
FROM orders
GROUP BY day
UNION ALL
SELECT
    s.day,
    (
        SELECT coalesce(sum(i.quantity * i.price), 0) FROM sale_items i
        WHERE i.sale_id = s.id
    )::bigint,
    0,
    0,
    0
FROM sales s
WHERE s.cancelled_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.day = s.day);
