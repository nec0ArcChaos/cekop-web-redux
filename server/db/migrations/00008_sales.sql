-- +goose Up
-- What was sold on a day, as the staff count it when the café closes.
CREATE TABLE sales (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    day           date        NOT NULL,
    -- Who saved it last. What was there before is in the change log.
    saved_by      bigint      NOT NULL REFERENCES employees (id),
    saved_at      timestamptz NOT NULL DEFAULT now(),
    -- Once it is cancelled it no longer counts, and is only kept for the record.
    cancelled_by  bigint      REFERENCES employees (id),
    cancelled_at  timestamptz,
    cancel_reason text,
    -- Goes up with every change to the day, which shows that someone else was
    -- first. After a cancelled row, the next one for that day goes on counting.
    version       integer     NOT NULL,
    CONSTRAINT sales_cancelled CHECK (num_nulls(cancelled_by, cancelled_at, cancel_reason) IN (0, 3))
);

CREATE UNIQUE INDEX sales_day_idx ON sales (day) WHERE cancelled_at IS NULL;

CREATE TABLE sale_items (
    sale_id    bigint  NOT NULL REFERENCES sales (id),
    variant_id bigint  NOT NULL REFERENCES product_variants (id),
    quantity   integer NOT NULL CHECK (quantity > 0),
    -- What one cost at that moment, in rupiah. It stays the same if the product
    -- gets another price.
    price      bigint  NOT NULL CHECK (price > 0),
    PRIMARY KEY (sale_id, variant_id)
);

UPDATE roles SET permissions = permissions || '{sales,sales_reports}'
WHERE code = 'admin';

UPDATE roles SET permissions = array_append(permissions, 'sales')
WHERE code IN ('bartender', 'cashier');
