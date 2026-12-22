-- +goose Up
-- The POS keeps its orders and cash counts on the tablet now, so the server only
-- knows the sales that staff record.

DROP VIEW sold_items;
DROP VIEW day_totals;

-- What was sold each day, and at which price.
CREATE VIEW sold_items AS
SELECT s.day, i.variant_id, i.quantity, i.price
FROM sales s
JOIN sale_items i ON i.sale_id = s.id
WHERE s.cancelled_at IS NULL;

-- What came in on each day, in rupiah. How customers paid and which discount
-- they got is not known yet, so those are 0.
CREATE VIEW day_totals AS
SELECT
    s.day,
    (
        SELECT coalesce(sum(i.quantity * i.price), 0) FROM sale_items i
        WHERE i.sale_id = s.id
    )::bigint AS total,
    0::bigint AS discount,
    0::bigint AS cash,
    0::bigint AS qris
FROM sales s
WHERE s.cancelled_at IS NULL;

DROP TABLE cash_counts;
DROP TABLE order_items;
DROP TABLE orders;

UPDATE roles SET permissions = array_remove(array_remove(permissions, 'orders'), 'discounts');

-- Bartenders and cashiers no longer log in to the back office. A role that
-- someone still has stays, as an ordinary role, so nobody loses their access.
DELETE FROM roles r
WHERE r.code IN ('bartender', 'cashier')
    AND NOT EXISTS (SELECT 1 FROM employees e WHERE e.role_id = r.id);

UPDATE roles SET code = NULL
WHERE code IN ('bartender', 'cashier');
