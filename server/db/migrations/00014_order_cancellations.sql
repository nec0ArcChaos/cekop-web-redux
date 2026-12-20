-- +goose Up
-- Once an order is cancelled it no longer counts, and is only kept for the
-- record.
ALTER TABLE orders
    ADD COLUMN cancelled_by bigint REFERENCES employees (id),
    ADD COLUMN cancelled_at timestamptz,
    ADD COLUMN cancel_reason text,
    ADD CONSTRAINT orders_cancelled CHECK (
        num_nulls(cancelled_by, cancelled_at, cancel_reason) IN (0, 3)
    );

-- The same as before, without the cancelled orders. If a day has no others, its
-- count by hand counts again.
CREATE OR REPLACE VIEW sold_items AS
SELECT o.day, i.variant_id, i.quantity, i.price
FROM orders o
JOIN order_items i ON i.order_id = o.id
WHERE o.cancelled_at IS NULL
UNION ALL
SELECT s.day, i.variant_id, i.quantity, i.price
FROM sales s
JOIN sale_items i ON i.sale_id = s.id
WHERE s.cancelled_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.day = s.day AND o.cancelled_at IS NULL);

CREATE OR REPLACE VIEW day_totals AS
SELECT
    day,
    sum(total)::bigint AS total,
    sum(discount)::bigint AS discount,
    coalesce(sum(total) FILTER (WHERE payment = 'cash'), 0)::bigint AS cash,
    coalesce(sum(total) FILTER (WHERE payment = 'qris'), 0)::bigint AS qris
FROM orders
WHERE cancelled_at IS NULL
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
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.day = s.day AND o.cancelled_at IS NULL);
