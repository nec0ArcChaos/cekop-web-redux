-- +goose Up
-- Sales come in as a file for each day: from the POS, signed with the key of the
-- tablet, or filled in by hand.

-- The public half of the key on a POS tablet. Only a file signed with the other
-- half, which never leaves the tablet, counts as coming from the POS.
CREATE TABLE cashier_keys (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- As the POS shows it, such as 1A2B-3C4D-5E6F-7A8B.
    code       text        NOT NULL,
    name       text        NOT NULL,
    -- SubjectPublicKeyInfo, as the POS exports it.
    public_key bytea       NOT NULL,
    added_by   bigint      NOT NULL REFERENCES employees (id),
    added_at   timestamptz NOT NULL DEFAULT now(),
    removed_by bigint      REFERENCES employees (id),
    removed_at timestamptz,
    CONSTRAINT cashier_keys_removed CHECK (num_nulls(removed_by, removed_at) IN (0, 2))
);

CREATE UNIQUE INDEX cashier_keys_code_idx ON cashier_keys (code) WHERE removed_at IS NULL;

DROP VIEW sold_items;
DROP VIEW day_totals;

-- What was there before was filled in by hand, and nothing else is known of it.
ALTER TABLE sales
    ADD COLUMN cashier_key_id   bigint REFERENCES cashier_keys (id),
    ADD COLUMN signature        bytea,
    ADD COLUMN orders           integer NOT NULL DEFAULT 0 CHECK (orders >= 0),
    ADD COLUMN discount         bigint  NOT NULL DEFAULT 0 CHECK (discount >= 0),
    ADD COLUMN cash             bigint  NOT NULL DEFAULT 0 CHECK (cash >= 0),
    ADD COLUMN qris             bigint  NOT NULL DEFAULT 0 CHECK (qris >= 0),
    ADD COLUMN cancelled_orders integer NOT NULL DEFAULT 0 CHECK (cancelled_orders >= 0),
    ADD COLUMN cancelled_total  bigint  NOT NULL DEFAULT 0 CHECK (cancelled_total >= 0),
    -- What was in the drawer, if it was counted.
    ADD COLUMN opening_cash     bigint CHECK (opening_cash >= 0),
    ADD COLUMN closing_cash     bigint CHECK (closing_cash >= 0),
    ADD CONSTRAINT sales_signed CHECK (num_nulls(cashier_key_id, signature) IN (0, 2));

ALTER TABLE sales
    ALTER COLUMN orders DROP DEFAULT,
    ALTER COLUMN discount DROP DEFAULT,
    ALTER COLUMN cash DROP DEFAULT,
    ALTER COLUMN qris DROP DEFAULT,
    ALTER COLUMN cancelled_orders DROP DEFAULT,
    ALTER COLUMN cancelled_total DROP DEFAULT;

-- Items keep the code and the name they had in the file, so that they stay
-- readable when the menu changes. A code that the menu does not know has no
-- variant. The same item can have been sold at two prices on one day.
ALTER TABLE sale_items
    ADD COLUMN code text,
    ADD COLUMN name text;

UPDATE sale_items i
SET
    code = v.code,
    name = CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END
FROM product_variants v
JOIN products p ON p.id = v.product_id
WHERE v.id = i.variant_id;

ALTER TABLE sale_items
    DROP CONSTRAINT sale_items_pkey,
    ALTER COLUMN code SET NOT NULL,
    ALTER COLUMN name SET NOT NULL,
    ALTER COLUMN variant_id DROP NOT NULL,
    ADD PRIMARY KEY (sale_id, code, price);

CREATE INDEX sale_items_variant_idx ON sale_items (variant_id);

-- What was sold each day, and at which price.
CREATE VIEW sold_items AS
SELECT s.day, i.variant_id, i.code, i.name, i.quantity, i.price
FROM sales s
JOIN sale_items i ON i.sale_id = s.id
WHERE s.cancelled_at IS NULL;

-- What came in on each day, in rupiah. Cash and QRIS are 0 when the file did not
-- say how customers paid.
CREATE VIEW day_totals AS
SELECT
    s.day,
    (
        (SELECT coalesce(sum(i.quantity * i.price), 0) FROM sale_items i WHERE i.sale_id = s.id)
        - s.discount
    )::bigint AS total,
    s.discount,
    s.cash,
    s.qris,
    s.cashier_key_id IS NULL AS manual
FROM sales s
WHERE s.cancelled_at IS NULL;
