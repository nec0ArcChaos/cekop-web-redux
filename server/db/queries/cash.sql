-- name: AddCashCount :exec
-- Changes nothing if the count is there already.
INSERT INTO cash_counts (id, day, kind, amount, note, counted_by, sent_by, counted_at)
VALUES (@id, @day, @kind, @amount, @note, @counted_by, @sent_by, @counted_at)
ON CONFLICT (id) DO NOTHING;

-- name: ListCashCounts :many
-- The counts of a day, the latest last.
SELECT
    sqlc.embed(c),
    e.name AS counted_by
FROM cash_counts c
JOIN employees e ON e.id = c.counted_by
WHERE c.day = $1
ORDER BY c.counted_at, c.received_at, c.id;
