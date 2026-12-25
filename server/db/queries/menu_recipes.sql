-- name: ListMenu :many
-- What is on the menu, and what is no longer on it but has a recipe, in the
-- order of the menu.
SELECT
    v.id,
    c.name AS category,
    p.name AS product,
    v.name,
    v.price,
    (v.active AND p.active)::bool AS on_menu,
    r.version AS recipe_version,
    r.saved_at,
    e.name AS saved_by_name
FROM product_variants v
JOIN products p ON p.id = v.product_id
JOIN categories c ON c.id = p.category_id
LEFT JOIN menu_recipes r ON r.variant_id = v.id
LEFT JOIN employees e ON e.id = r.saved_by
WHERE (v.active AND p.active) OR r.variant_id IS NOT NULL
ORDER BY c.id, lower(p.name), v.id;

-- name: FindMenuRecipe :one
-- An item that can have a recipe, with the version of its recipe, or 0 if it
-- has none yet.
SELECT
    (CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END)::text AS name,
    (v.active AND p.active)::bool AS on_menu,
    coalesce(r.version, 0)::integer AS version
FROM product_variants v
JOIN products p ON p.id = v.product_id
LEFT JOIN menu_recipes r ON r.variant_id = v.id
WHERE v.id = $1;

-- name: SaveMenuRecipe :exec
INSERT INTO menu_recipes (variant_id, saved_by)
VALUES ($1, $2)
ON CONFLICT (variant_id) DO UPDATE
SET version = menu_recipes.version + 1, saved_by = excluded.saved_by, saved_at = now();

-- name: ListMenuRecipeLines :many
-- The lines of every recipe, each in its own order.
SELECT * FROM menu_recipe_lines
ORDER BY variant_id, position;

-- name: DeleteMenuRecipeLines :exec
DELETE FROM menu_recipe_lines
WHERE variant_id = $1;

-- name: AddMenuRecipeLines :copyfrom
INSERT INTO menu_recipe_lines (variant_id, position, ingredient_id, batch_id, quantity)
VALUES ($1, $2, $3, $4, $5);
