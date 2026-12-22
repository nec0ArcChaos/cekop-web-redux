-- name: ListExpenseCategories :many
-- Says how many expenses each has, also cancelled ones, because only a
-- category without any can be deleted.
SELECT c.id, c.name, count(e.id) AS used
FROM expense_categories c
LEFT JOIN expenses e ON e.category_id = c.id
GROUP BY c.id
ORDER BY lower(c.name), c.id;

-- name: LockExpenseCategories :exec
-- Two people who add the same new category at once get one category.
SELECT pg_advisory_xact_lock(hashtextextended('expense categories', 0));

-- name: GetExpenseCategory :one
SELECT c.id, c.name, EXISTS (SELECT 1 FROM expenses e WHERE e.category_id = c.id) AS used
FROM expense_categories c
WHERE c.id = $1
FOR NO KEY UPDATE OF c;

-- name: FindExpenseCategory :one
SELECT * FROM expense_categories
WHERE lower(name) = lower(@name) AND id <> @id;

-- name: AddExpenseCategory :one
INSERT INTO expense_categories (name)
VALUES ($1)
RETURNING id;

-- name: RenameExpenseCategory :exec
UPDATE expense_categories
SET name = $2
WHERE id = $1;

-- name: DeleteExpenseCategory :execrows
-- Deletes nothing if an expense that was added in the meantime has it.
DELETE FROM expense_categories c
WHERE c.id = $1
    AND NOT EXISTS (SELECT 1 FROM expenses e WHERE e.category_id = c.id);

-- name: FindExpenses :many
-- Leave out a filter to find them all. The newest day comes first.
SELECT
    sqlc.embed(e),
    c.name AS category,
    a.name AS added_by_name,
    x.name AS cancelled_by_name
FROM expenses e
JOIN expense_categories c ON c.id = e.category_id
JOIN employees a ON a.id = e.added_by
LEFT JOIN employees x ON x.id = e.cancelled_by
WHERE (e.id = sqlc.narg('id') OR sqlc.narg('id') IS NULL)
    AND (e.day >= sqlc.narg('from')::date OR sqlc.narg('from') IS NULL)
    AND (e.day <= sqlc.narg('to')::date OR sqlc.narg('to') IS NULL)
ORDER BY e.day DESC, e.id DESC;

-- name: LockExpenses :exec
-- An import checks which rows are already there. Others wait until it is done,
-- so that the same file is not imported twice at once.
SELECT pg_advisory_xact_lock(hashtextextended('expenses', 0));

-- name: AddExpense :one
INSERT INTO expenses (day, unit, category_id, description, amount, added_by)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING id;

-- name: LockExpense :exec
SELECT 1
FROM expenses
WHERE id = $1
FOR NO KEY UPDATE;

-- name: CancelExpense :exec
UPDATE expenses
SET cancelled_by = $2, cancelled_at = now(), cancel_reason = $3, version = version + 1
WHERE id = $1;
