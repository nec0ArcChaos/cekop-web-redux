-- +goose Up
-- A reservation now has a price: what the chosen menu costs, plus the fee for
-- the visit. Staff write down when it is paid.

-- Bartenders no longer log in to the back office, so the café keeps a list of
-- their names.
CREATE TABLE bartenders (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        text        NOT NULL CHECK (name <> ''),
    active      boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    employee_id bigint
);

-- Everyone who made drinks before, and everyone who still has the old role of
-- bartender or cashier. Those roles lost their code in 00017.
INSERT INTO bartenders (name, active, employee_id)
SELECT e.name, e.active, e.id
FROM employees e
JOIN roles r ON r.id = e.role_id
WHERE e.id IN (SELECT bartender_id FROM reservations)
    OR (r.code IS NULL AND r.name IN ('Bartender', 'Kasir'))
ORDER BY e.id;

ALTER TABLE reservations
    DROP CONSTRAINT reservations_prepared,
    DROP CONSTRAINT reservations_bartender_id_fkey;

UPDATE reservations r
SET bartender_id = b.id
FROM bartenders b
WHERE b.employee_id = r.bartender_id;

ALTER TABLE reservations
    ADD CONSTRAINT reservations_bartender_id_fkey FOREIGN KEY (bartender_id) REFERENCES bartenders (id);

ALTER TABLE bartenders DROP COLUMN employee_id;

-- What the customer gets, with the price at the time it was chosen. Like a sale,
-- it keeps the code and the name as text, so it still says what was chosen when
-- the menu changes later.
CREATE TABLE reservation_items (
    reservation_id bigint   NOT NULL REFERENCES reservations (id),
    position       smallint NOT NULL,
    code           text     NOT NULL,
    name           text     NOT NULL CHECK (name <> ''),
    price          bigint   NOT NULL CHECK (price >= 0),
    PRIMARY KEY (reservation_id, position),
    UNIQUE (reservation_id, code)
);

-- The menu was the names, joined by " + ". A name that is no longer on the menu
-- gets a code of its own and no price.
INSERT INTO reservation_items (reservation_id, position, code, name, price)
SELECT
    r.id,
    chosen.position,
    coalesce(v.code, 'LAMA-' || chosen.position),
    chosen.name,
    coalesce(v.price, 0)
FROM reservations r
CROSS JOIN LATERAL unnest(string_to_array(r.menu, ' + ')) WITH ORDINALITY AS chosen (name, position)
LEFT JOIN LATERAL (
    SELECT v.code, v.price
    FROM product_variants v
    JOIN products p ON p.id = v.product_id
    WHERE CASE WHEN v.name = '' THEN p.name ELSE p.name || ', ' || v.name END = chosen.name
    ORDER BY v.active DESC, v.id
    LIMIT 1
) v ON true
WHERE chosen.name <> '';

-- The fee is what the visit costs on top of the menu, as it was when the
-- reservation was confirmed. The price is what the customer pays: the menu and
-- the fee together, unless an owner changed it.
ALTER TABLE reservations
    ADD COLUMN menu_price   bigint      NOT NULL DEFAULT 0 CHECK (menu_price >= 0),
    ADD COLUMN fee          bigint      NOT NULL DEFAULT 0 CHECK (fee >= 0),
    ADD COLUMN price        bigint      NOT NULL DEFAULT 0 CHECK (price >= 0),
    ADD COLUMN price_set_by bigint      REFERENCES employees (id),
    ADD COLUMN paid_at      timestamptz,
    ADD COLUMN paid_by      bigint      REFERENCES employees (id),
    ADD COLUMN payment      text        CHECK (payment IN ('cash', 'transfer')),
    ADD CONSTRAINT reservations_paid CHECK (num_nulls(paid_at, paid_by, payment) IN (0, 3));

-- There was no fee before. The total was only ever used for deliveries.
UPDATE reservations r
SET
    menu_price = items.total,
    price = CASE WHEN r.total > 0 THEN r.total ELSE items.total END
FROM (
    SELECT reservation_id, sum(price) AS total
    FROM reservation_items
    GROUP BY reservation_id
) items
WHERE items.reservation_id = r.id;

ALTER TABLE reservations
    DROP COLUMN menu,
    DROP COLUMN total,
    ADD CONSTRAINT reservations_prepared CHECK (
        status IN ('waiting', 'declined', 'cancelled') OR bartender_id IS NOT NULL
    );

CREATE INDEX reservations_paid_at_idx ON reservations (paid_at) WHERE paid_at IS NOT NULL;

ALTER TABLE reservation_settings
    ADD COLUMN fee bigint NOT NULL DEFAULT 50000 CHECK (fee >= 0);
