-- name: GetCredentials :one
SELECT id, password_hash
FROM employees
WHERE username = $1 AND active;

-- name: GetPasswordHash :one
SELECT password_hash
FROM employees
WHERE id = $1;

-- name: SetPasswordHash :exec
UPDATE employees
SET password_hash = $2, password_temporary = $3
WHERE id = $1;

-- name: CreateSession :exec
INSERT INTO sessions (token_hash, employee_id, expires_at)
VALUES ($1, $2, $3);

-- name: GetSession :one
SELECT
    s.created_at,
    s.expires_at,
    e.id AS employee_id,
    e.name,
    e.username,
    e.password_temporary,
    r.name AS role,
    (r.code IS NOT DISTINCT FROM 'owner')::boolean AS is_owner,
    r.permissions
FROM sessions s
JOIN employees e ON e.id = s.employee_id
JOIN roles r ON r.id = e.role_id
WHERE s.token_hash = $1 AND s.expires_at > now() AND e.active;

-- name: ExtendSession :exec
UPDATE sessions
SET expires_at = $2
WHERE token_hash = $1;

-- name: DeleteSession :exec
DELETE FROM sessions
WHERE token_hash = $1;

-- name: DeleteEmployeeSessions :exec
DELETE FROM sessions
WHERE employee_id = $1;

-- name: DeleteOtherSessions :exec
DELETE FROM sessions
WHERE employee_id = $1 AND token_hash <> $2;

-- name: DeleteExpiredSessions :exec
DELETE FROM sessions
WHERE expires_at <= now();

-- name: ListOwnerUsernames :many
SELECT e.username
FROM employees e
JOIN roles r ON r.id = e.role_id
WHERE r.code = 'owner'
ORDER BY e.username;

-- name: CreateOwner :exec
INSERT INTO employees (name, username, password_hash, role_id)
SELECT @name, @username, @password_hash, id
FROM roles
WHERE code = 'owner';

-- name: SetOwnerPasswordHash :one
UPDATE employees e
SET password_hash = @password_hash, password_temporary = false, active = true
FROM roles r
WHERE r.id = e.role_id AND r.code = 'owner' AND e.username = @username
RETURNING e.id;
