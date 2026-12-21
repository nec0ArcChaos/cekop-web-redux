-- name: ListCategories :many
SELECT * FROM categories
ORDER BY id;

-- name: KeepCategory :one
-- Nobody can delete the category until the transaction is done.
SELECT name FROM categories
WHERE id = $1
FOR KEY SHARE;

-- name: LockCategory :one
SELECT name FROM categories
WHERE id = $1
FOR NO KEY UPDATE;

-- name: AddCategory :one
INSERT INTO categories (name)
VALUES ($1)
RETURNING id;

-- name: EditCategory :exec
UPDATE categories
SET name = $2
WHERE id = $1;

-- name: DeleteCategory :one
DELETE FROM categories
WHERE id = $1
RETURNING name;

-- name: ListProducts :many
SELECT * FROM products
ORDER BY lower(name);

-- name: ListVariants :many
-- Leave out the product to get the variants of all of them.
SELECT * FROM product_variants
WHERE active
    AND (product_id = sqlc.narg('product_id') OR sqlc.narg('product_id') IS NULL)
ORDER BY id;

-- name: LockProduct :one
SELECT
    p.name,
    c.name AS category,
    p.active,
    p.version
FROM products p
JOIN categories c ON c.id = p.category_id
WHERE p.id = $1
FOR NO KEY UPDATE OF p;

-- name: AddProduct :one
INSERT INTO products (category_id, name)
VALUES ($1, $2)
RETURNING id;

-- name: EditProduct :exec
UPDATE products
SET category_id = $2, name = $3, version = version + 1
WHERE id = $1;

-- name: SetProductActive :exec
UPDATE products
SET active = $2
WHERE id = $1;

-- name: AddVariant :exec
INSERT INTO product_variants (product_id, name, price)
VALUES ($1, $2, $3);

-- name: EditVariant :exec
UPDATE product_variants
SET name = $2, price = $3
WHERE id = $1;

-- name: RemoveVariant :exec
UPDATE product_variants
SET active = false
WHERE id = $1;

-- name: LockVariant :one
SELECT
    v.product_id,
    p.name AS product,
    v.name,
    v.sold_out
FROM product_variants v
JOIN products p ON p.id = v.product_id
WHERE v.id = $1 AND v.active
FOR NO KEY UPDATE OF v;

-- name: SetVariantSoldOut :exec
UPDATE product_variants
SET sold_out = $2
WHERE id = $1;

-- name: ListAllVariants :many
-- Also the removed ones, which a menu file can still name.
SELECT v.*, p.name AS product
FROM product_variants v
JOIN products p ON p.id = v.product_id
ORDER BY v.id;

-- name: FindCategory :one
SELECT id FROM categories
WHERE lower(name) = lower(@name::text);

-- name: FindProduct :one
SELECT id FROM products
WHERE lower(name) = lower(@name::text);
