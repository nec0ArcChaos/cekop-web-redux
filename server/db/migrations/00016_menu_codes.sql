-- +goose Up
-- The code that the menu file and the POS know a variant by, such as M-0012.
-- It comes from the id, so it never changes and is never used twice.
ALTER TABLE product_variants
    ADD COLUMN code text NOT NULL GENERATED ALWAYS AS (
        'M-' || CASE WHEN id < 10000 THEN lpad(id::text, 4, '0') ELSE id::text END
    ) STORED;

CREATE UNIQUE INDEX product_variants_code_idx ON product_variants (code);
