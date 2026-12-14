-- +goose Up
-- The menu, in the order in which the categories were added.
CREATE TABLE categories (
    id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text   NOT NULL CHECK (name <> '')
);

CREATE UNIQUE INDEX categories_name_idx ON categories (lower(name));

INSERT INTO categories (name) VALUES
    ('Kopi'),
    ('Non-kopi'),
    ('Makanan');

CREATE TABLE products (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id bigint      NOT NULL REFERENCES categories (id),
    name        text        NOT NULL CHECK (name <> ''),
    -- False once the café stops selling it. It stays for the sales from before.
    active      boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    -- Goes up with every edit, which shows that someone else was first.
    version     integer     NOT NULL DEFAULT 1
);

CREATE UNIQUE INDEX products_name_idx ON products (lower(name));
CREATE INDEX products_category_id_idx ON products (category_id);

-- What customers choose between, such as hot or iced. A product has at least one.
CREATE TABLE product_variants (
    id         bigint  GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id bigint  NOT NULL REFERENCES products (id),
    name       text    NOT NULL, -- empty if it is the only one
    price      bigint  NOT NULL CHECK (price >= 0), -- in rupiah, 0 until someone sets it
    sold_out   boolean NOT NULL DEFAULT false,
    -- False once it is removed. It stays for the same reason as the product.
    active     boolean NOT NULL DEFAULT true
);

CREATE INDEX product_variants_product_id_idx ON product_variants (product_id);

UPDATE roles SET permissions = permissions || '{products,prices}'
WHERE code = 'admin';
