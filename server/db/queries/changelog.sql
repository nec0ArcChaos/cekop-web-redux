-- name: AddChange :exec
INSERT INTO change_log (employee_id, action, subject_id, details)
VALUES ($1, $2, $3, $4);
