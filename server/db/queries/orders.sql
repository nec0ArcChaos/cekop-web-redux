-- name: AddOrder :one
-- Finds nothing if the order is there already.
INSERT INTO orders (
    uuid, day, number, made_by, sent_by, made_at, customer_name, service,
    discount, discount_percent, total, payment, cash_received
)
VALUES (
    @uuid, @day, @number, @made_by, @sent_by, @made_at, @customer_name, @service,
    @discount, sqlc.narg('discount_percent'), @total, @payment, sqlc.narg('cash_received')
)
ON CONFLICT (uuid) DO NOTHING
RETURNING id;

-- name: AddOrderItems :copyfrom
INSERT INTO order_items (order_id, variant_id, quantity, price, menu_price)
VALUES ($1, $2, $3, $4, $5);

-- name: GetRights :one
-- What an employee may do, also one whose account is switched off by now.
SELECT
    (r.code IS NOT DISTINCT FROM 'owner')::boolean AS is_owner,
    r.permissions
FROM employees e
JOIN roles r ON r.id = e.role_id
WHERE e.id = $1;

-- name: LockOrder :one
-- Others who cancel it wait until the transaction is done.
SELECT *
FROM orders
WHERE uuid = $1
FOR UPDATE;

-- name: CancelOrder :exec
UPDATE orders
SET
    cancelled_by = @cancelled_by::bigint,
    cancelled_at = @cancelled_at::timestamptz,
    cancel_reason = @reason::text
WHERE id = @id;

-- name: GetLastOrderNumber :one
SELECT coalesce(max(number), 0)::integer
FROM orders
WHERE day = $1;

-- name: EraseCustomerNames :execrows
UPDATE orders
SET customer_name = ''
WHERE made_at < $1 AND customer_name <> '';

-- name: ListOrders :many
-- The orders of a day, the latest first, also the cancelled ones.
SELECT
    sqlc.embed(o),
    e.name AS made_by,
    c.name AS cancelled_by
FROM orders o
JOIN employees e ON e.id = o.made_by
LEFT JOIN employees c ON c.id = o.cancelled_by
WHERE o.day = $1
ORDER BY o.made_at DESC, o.id DESC;

-- name: ListOrderItems :many
-- What all of those contain.
SELECT
    sqlc.embed(i),
    p.name AS product,
    v.name AS variant
FROM order_items i
JOIN orders o ON o.id = i.order_id
JOIN product_variants v ON v.id = i.variant_id
JOIN products p ON p.id = v.product_id
WHERE o.day = $1
ORDER BY lower(p.name), v.id;
