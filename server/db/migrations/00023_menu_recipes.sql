-- +goose Up
-- What one of an item on the menu takes: portions of batches, and ingredients
-- that go straight into the cup, such as the cup itself, a straw or ice.
CREATE TABLE menu_recipes (
    variant_id bigint      PRIMARY KEY REFERENCES product_variants (id),
    version    integer     NOT NULL DEFAULT 1,
    saved_by   bigint      NOT NULL REFERENCES employees (id),
    saved_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE menu_recipe_lines (
    variant_id    bigint        NOT NULL REFERENCES menu_recipes (variant_id),
    position      smallint      NOT NULL,
    ingredient_id bigint        REFERENCES ingredients (id),
    batch_id      bigint        REFERENCES batches (id),
    quantity      numeric(14,3) NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (variant_id, position),
    CONSTRAINT menu_recipe_lines_one CHECK (num_nonnulls(ingredient_id, batch_id) = 1)
);

CREATE UNIQUE INDEX menu_recipe_lines_ingredient_idx ON menu_recipe_lines (variant_id, ingredient_id);
CREATE UNIQUE INDEX menu_recipe_lines_batch_idx ON menu_recipe_lines (variant_id, batch_id);
CREATE INDEX menu_recipe_lines_ingredient_id_idx ON menu_recipe_lines (ingredient_id);
CREATE INDEX menu_recipe_lines_batch_id_idx ON menu_recipe_lines (batch_id);

-- The ingredients that a sales file or a paid reservation used, with the
-- recipes as they were then, so that changing a recipe does not change what
-- went before. The day is the one of the file, or the one the reservation was
-- paid on. A file that is replaced or cancelled no longer counts; the rows of
-- a payment that is taken back are removed.
CREATE TABLE stock_usage (
    sale_id        bigint        REFERENCES sales (id),
    reservation_id bigint        REFERENCES reservations (id),
    variant_id     bigint        NOT NULL REFERENCES product_variants (id),
    ingredient_id  bigint        NOT NULL REFERENCES ingredients (id),
    quantity       numeric(14,3) NOT NULL CHECK (quantity > 0),
    CONSTRAINT stock_usage_one CHECK (num_nonnulls(sale_id, reservation_id) = 1)
);

CREATE UNIQUE INDEX stock_usage_sale_idx ON stock_usage (sale_id, variant_id, ingredient_id)
WHERE sale_id IS NOT NULL;
CREATE UNIQUE INDEX stock_usage_reservation_idx ON stock_usage (reservation_id, variant_id, ingredient_id)
WHERE reservation_id IS NOT NULL;
CREATE INDEX stock_usage_variant_id_idx ON stock_usage (variant_id);
CREATE INDEX stock_usage_ingredient_id_idx ON stock_usage (ingredient_id);
