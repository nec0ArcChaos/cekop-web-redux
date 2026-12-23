-- name: ListFinanceDays :many
-- Has a row for every day, also if nothing is known about it. The café earns
-- what was sold on a day, the reservations what was paid on it.
WITH span AS (
    SELECT @from_day::date AS first_day, @until_day::date AS last_day
),
paid AS (
    SELECT (r.paid_at AT TIME ZONE 'Asia/Jakarta')::date AS day, sum(r.price) AS income, count(*) AS count
    FROM reservations r, span s
    WHERE r.paid_at >= s.first_day::timestamp AT TIME ZONE 'Asia/Jakarta'
        AND r.paid_at < (s.last_day + 1)::timestamp AT TIME ZONE 'Asia/Jakarta'
    GROUP BY 1
),
spent AS (
    SELECT
        e.day,
        sum(e.amount) FILTER (WHERE e.unit = 'cafe') AS cafe,
        sum(e.amount) FILTER (WHERE e.unit = 'reservations') AS reservations
    FROM expenses e, span s
    WHERE e.cancelled_at IS NULL AND e.day BETWEEN s.first_day AND s.last_day
    GROUP BY e.day
)
SELECT
    d.day::date AS day,
    (t.day IS NOT NULL)::bool AS recorded,
    EXISTS (
        SELECT 1 FROM closings c
        WHERE d.day BETWEEN c.first_day AND c.last_day
    ) AS closed,
    coalesce(t.total, 0)::bigint AS cafe_income,
    coalesce(p.income, 0)::bigint AS reservation_income,
    coalesce(p.count, 0)::bigint AS paid_reservations,
    coalesce(x.cafe, 0)::bigint AS cafe_expenses,
    coalesce(x.reservations, 0)::bigint AS reservation_expenses
FROM span s
CROSS JOIN generate_series(s.first_day, s.last_day, interval '1 day') AS d (day)
LEFT JOIN day_totals t ON t.day = d.day
LEFT JOIN paid p ON p.day = d.day
LEFT JOIN spent x ON x.day = d.day
ORDER BY d.day;

-- name: ListExpenseTotals :many
-- What was spent on each category, the most first. Categories without
-- expenses in the period are left out.
SELECT
    c.name AS category,
    coalesce(sum(e.amount) FILTER (WHERE e.unit = 'cafe'), 0)::bigint AS cafe,
    coalesce(sum(e.amount) FILTER (WHERE e.unit = 'reservations'), 0)::bigint AS reservations,
    sum(e.amount)::bigint AS total
FROM expenses e
JOIN expense_categories c ON c.id = e.category_id
WHERE e.cancelled_at IS NULL AND e.day BETWEEN @from_day::date AND @until_day::date
GROUP BY c.id
ORDER BY total DESC, lower(c.name);
