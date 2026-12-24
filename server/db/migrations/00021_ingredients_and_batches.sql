-- +goose Up
-- The café keeps stock of the ingredients it buys. Everything on the menu is
-- made from batches: a batch is a recipe that is mixed at once, such as a litre
-- of base for eight cups. Making one is not written down, so a cup that is sold
-- takes its share of the ingredients straight away (see internal/stock).

CREATE TABLE ingredients (
    id         bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text          NOT NULL CHECK (name <> ''),
    unit       text          NOT NULL CHECK (unit IN ('g', 'ml', 'pcs')),
    -- What one pack holds, such as 1000 for a carton of milk, to help when
    -- buying and counting. Null if it is not bought in packs.
    pack_size  numeric(14,3) CHECK (pack_size > 0),
    -- Below this, the stock is running low. 0 never warns.
    minimum    numeric(14,3) NOT NULL DEFAULT 0 CHECK (minimum >= 0),
    active     boolean       NOT NULL DEFAULT true,
    version    integer       NOT NULL DEFAULT 1,
    created_at timestamptz   NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX ingredients_name_idx ON ingredients (lower(name));

CREATE TABLE batches (
    id         bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text          NOT NULL CHECK (name <> ''),
    -- What one batch makes, such as 8 portions or 1000 ml.
    unit       text          NOT NULL CHECK (unit IN ('porsi', 'ml', 'g', 'pcs')),
    yield      numeric(14,3) NOT NULL CHECK (yield > 0),
    active     boolean       NOT NULL DEFAULT true,
    version    integer       NOT NULL DEFAULT 1,
    created_at timestamptz   NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX batches_name_idx ON batches (lower(name));

-- What goes into one batch: an ingredient, or some of another batch that is made
-- beforehand, such as liquid palm sugar. The quantity is in the unit of what goes
-- in.
CREATE TABLE batch_lines (
    batch_id       bigint        NOT NULL REFERENCES batches (id),
    position       smallint      NOT NULL,
    ingredient_id  bigint        REFERENCES ingredients (id),
    inner_batch_id bigint        REFERENCES batches (id),
    quantity       numeric(14,3) NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (batch_id, position),
    CONSTRAINT batch_lines_one CHECK (num_nonnulls(ingredient_id, inner_batch_id) = 1),
    CONSTRAINT batch_lines_not_itself CHECK (inner_batch_id <> batch_id)
);

CREATE UNIQUE INDEX batch_lines_ingredient_idx ON batch_lines (batch_id, ingredient_id);
CREATE UNIQUE INDEX batch_lines_inner_batch_idx ON batch_lines (batch_id, inner_batch_id);
CREATE INDEX batch_lines_ingredient_id_idx ON batch_lines (ingredient_id);
CREATE INDEX batch_lines_inner_batch_id_idx ON batch_lines (inner_batch_id);

UPDATE roles SET permissions = array_append(permissions, 'stock')
WHERE code = 'admin';
