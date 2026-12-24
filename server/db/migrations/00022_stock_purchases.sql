-- +goose Up
-- What was bought of each ingredient, and for how much. What is left, and what
-- it is worth, is worked out from these records (see internal/stock), so they
-- are never changed: a row that was wrong is cancelled with a reason, like an
-- expense.

CREATE TABLE stock_purchases (
    id            bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    day           date          NOT NULL,
    ingredient_id bigint        NOT NULL REFERENCES ingredients (id),
    quantity      numeric(14,3) NOT NULL CHECK (quantity > 0),
    -- What all of it cost, in rupiah. 0 for something that was given away.
    price         bigint        NOT NULL CHECK (price >= 0),
    -- What was there already when the café started keeping stock. It has a
    -- value, but the money went out before, so it is not spending.
    opening       boolean       NOT NULL DEFAULT false,
    shop          text          NOT NULL DEFAULT '',
    note          text          NOT NULL DEFAULT '',
    added_by      bigint        NOT NULL REFERENCES employees (id),
    added_at      timestamptz   NOT NULL DEFAULT now(),
    cancelled_by  bigint        REFERENCES employees (id),
    cancelled_at  timestamptz,
    cancel_reason text,
    version       integer       NOT NULL DEFAULT 1,
    CONSTRAINT stock_purchases_cancelled CHECK (num_nulls(cancelled_by, cancelled_at, cancel_reason) IN (0, 3))
);

CREATE INDEX stock_purchases_day_idx ON stock_purchases (day);
CREATE INDEX stock_purchases_ingredient_id_idx ON stock_purchases (ingredient_id, day);
