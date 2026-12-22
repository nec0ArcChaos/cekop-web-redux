-- name: ListCashierKeys :many
SELECT
    k.id,
    k.code,
    k.name,
    k.added_at,
    e.name AS added_by
FROM cashier_keys k
JOIN employees e ON e.id = k.added_by
WHERE k.removed_at IS NULL
ORDER BY k.added_at, k.id;

-- name: FindCashierKey :one
SELECT id, name, public_key
FROM cashier_keys
WHERE code = $1 AND removed_at IS NULL;

-- name: AddCashierKey :one
INSERT INTO cashier_keys (code, name, public_key, added_by)
VALUES ($1, $2, $3, $4)
RETURNING id;

-- name: RemoveCashierKey :one
UPDATE cashier_keys
SET removed_by = @removed_by::bigint, removed_at = now()
WHERE id = @id AND removed_at IS NULL
RETURNING code, name;
