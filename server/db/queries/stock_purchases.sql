-- name: FindStockPurchases :many
-- Leave out a filter to find them all. The newest day comes first.
SELECT
    sqlc.embed(p),
    i.name AS ingredient,
    i.unit,
    a.name AS added_by_name,
    x.name AS cancelled_by_name
FROM stock_purchases p
JOIN ingredients i ON i.id = p.ingredient_id
JOIN employees a ON a.id = p.added_by
LEFT JOIN employees x ON x.id = p.cancelled_by
WHERE (p.id = sqlc.narg('id') OR sqlc.narg('id') IS NULL)
    AND (p.day >= sqlc.narg('from')::date OR sqlc.narg('from') IS NULL)
    AND (p.day <= sqlc.narg('to')::date OR sqlc.narg('to') IS NULL)
ORDER BY p.day DESC, p.id DESC;

-- name: AddStockPurchase :one
INSERT INTO stock_purchases (day, ingredient_id, quantity, price, opening, shop, note, added_by)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING id;

-- name: LockStockPurchase :exec
SELECT 1
FROM stock_purchases
WHERE id = $1
FOR NO KEY UPDATE;

-- name: CancelStockPurchase :exec
UPDATE stock_purchases
SET cancelled_by = $2, cancelled_at = now(), cancel_reason = $3, version = version + 1
WHERE id = $1;

-- name: ListCountedPurchases :many
-- What the stock is worked out from. Leave out the ingredient for all of them.
SELECT id, day, ingredient_id, quantity, price, opening
FROM stock_purchases
WHERE cancelled_at IS NULL
    AND (ingredient_id = sqlc.narg('ingredient_id') OR sqlc.narg('ingredient_id') IS NULL)
ORDER BY day, id;
