-- name: ListIngredients :many
SELECT * FROM ingredients
ORDER BY lower(name), id;

-- name: LockIngredient :one
SELECT * FROM ingredients
WHERE id = $1
FOR NO KEY UPDATE;

-- name: AddIngredient :one
INSERT INTO ingredients (name, unit, pack_size, minimum)
VALUES ($1, $2, $3, $4)
RETURNING id;

-- name: EditIngredient :exec
UPDATE ingredients
SET name = $2, unit = $3, pack_size = $4, minimum = $5, version = version + 1
WHERE id = $1;

-- name: SetIngredientActive :exec
UPDATE ingredients
SET active = $2
WHERE id = $1;

-- name: ListBatches :many
SELECT * FROM batches
ORDER BY lower(name), id;

-- name: LockBatch :one
SELECT * FROM batches
WHERE id = $1
FOR NO KEY UPDATE;

-- name: AddBatch :one
INSERT INTO batches (name, unit, yield)
VALUES ($1, $2, $3)
RETURNING id;

-- name: EditBatch :exec
UPDATE batches
SET name = $2, unit = $3, yield = $4, version = version + 1
WHERE id = $1;

-- name: SetBatchActive :exec
UPDATE batches
SET active = $2
WHERE id = $1;

-- name: ListBatchLines :many
-- The lines of every batch, each recipe in its own order.
SELECT * FROM batch_lines
ORDER BY batch_id, position;

-- name: DeleteBatchLines :exec
DELETE FROM batch_lines
WHERE batch_id = $1;

-- name: AddBatchLines :copyfrom
INSERT INTO batch_lines (batch_id, position, ingredient_id, inner_batch_id, quantity)
VALUES ($1, $2, $3, $4, $5);

-- name: LockRecipes :exec
-- Changes to recipes wait for each other. Otherwise two batches could be made to
-- use each other at the same time, and neither change would notice.
SELECT pg_advisory_xact_lock(hashtextextended('recipes', 0));
