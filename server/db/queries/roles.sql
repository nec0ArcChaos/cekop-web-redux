-- name: ListRoles :many
SELECT
    r.id,
    r.name,
    (r.code IS NOT DISTINCT FROM 'owner')::boolean AS is_owner,
    r.permissions,
    (SELECT count(*) FROM employees e WHERE e.role_id = r.id) AS employee_count
FROM roles r
ORDER BY r.id;

-- name: LockRole :one
SELECT
    name,
    (code IS NOT DISTINCT FROM 'owner')::boolean AS is_owner,
    permissions
FROM roles
WHERE id = $1
FOR NO KEY UPDATE;

-- name: AddRole :one
INSERT INTO roles (name, permissions)
VALUES ($1, $2)
RETURNING id;

-- name: EditRole :exec
UPDATE roles
SET name = $2, permissions = $3
WHERE id = $1;

-- name: DeleteRole :exec
DELETE FROM roles
WHERE id = $1;
