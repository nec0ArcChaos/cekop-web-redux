-- name: ListEmployees :many
SELECT
    e.id,
    e.name,
    e.username,
    e.role_id,
    r.name AS role,
    e.active,
    e.password_temporary
FROM employees e
JOIN roles r ON r.id = e.role_id
ORDER BY e.name, e.id;

-- name: LockEmployee :one
SELECT
    e.name,
    e.username,
    e.role_id,
    r.name AS role,
    e.active
FROM employees e
JOIN roles r ON r.id = e.role_id
WHERE e.id = $1
FOR NO KEY UPDATE OF e;

-- name: AddEmployee :one
INSERT INTO employees (name, username, role_id, password_hash, password_temporary)
VALUES ($1, $2, $3, $4, true)
RETURNING id;

-- name: EditEmployee :exec
UPDATE employees
SET name = $2, username = $3, role_id = $4
WHERE id = $1;

-- name: SetEmployeeActive :exec
UPDATE employees
SET active = $2
WHERE id = $1;

-- name: ListRoles :many
SELECT id, name
FROM roles
ORDER BY id;

-- name: GetRoleName :one
SELECT name
FROM roles
WHERE id = $1;
