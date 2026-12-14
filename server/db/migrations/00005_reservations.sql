-- +goose Up
CREATE TABLE reservations (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    status       text        NOT NULL DEFAULT 'waiting' CHECK (status IN (
        'waiting', 'confirmed', 'on_the_way', 'done', 'no_show', 'declined', 'cancelled'
    )),
    -- Every day has a limited number of places.
    takes_place  boolean     NOT NULL GENERATED ALWAYS AS (status NOT IN ('declined', 'cancelled')) STORED,
    starts_at    timestamptz NOT NULL,
    name         text        NOT NULL CHECK (name <> ''),
    delivery     boolean     NOT NULL,
    -- These three are erased a while after the visit, see
    -- internal/reservations/erase.go. They are empty if they are not known.
    whatsapp     text        NOT NULL,
    address      text        NOT NULL,
    story        text        NOT NULL,
    -- Chosen when the reservation is confirmed. The total is what a delivery
    -- costs, in rupiah.
    bartender_id bigint      REFERENCES employees (id),
    menu         text        NOT NULL DEFAULT '',
    total        bigint      NOT NULL DEFAULT 0 CHECK (total >= 0),
    -- Who wrote it down. Null if the customer sent it from the website.
    added_by     bigint      REFERENCES employees (id),
    created_at   timestamptz NOT NULL DEFAULT now(),
    -- Goes up with every change, which shows that someone else was first.
    version      integer     NOT NULL DEFAULT 1,
    CONSTRAINT reservations_prepared CHECK (
        status IN ('waiting', 'declined', 'cancelled')
        OR (bartender_id IS NOT NULL AND menu <> '')
    )
);

CREATE INDEX reservations_starts_at_idx ON reservations (starts_at);

UPDATE roles SET permissions = array_append(permissions, 'reservations')
WHERE code IN ('admin', 'bartender');
