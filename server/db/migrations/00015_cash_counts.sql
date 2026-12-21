-- +goose Up
-- What staff counted in the drawer. The latest count of a day counts, and the
-- ones before it stay on record.
CREATE TABLE cash_counts (
    -- Comes from the POS, which can send a count twice if it got no answer.
    id          uuid        PRIMARY KEY,
    -- The same days as for orders, see internal/orders/orders.go.
    day         date        NOT NULL,
    kind        text        NOT NULL CHECK (kind IN ('opening', 'closing')),
    amount      bigint      NOT NULL CHECK (amount >= 0), -- in rupiah
    note        text        NOT NULL,
    counted_by  bigint      NOT NULL REFERENCES employees (id),
    sent_by     bigint      NOT NULL REFERENCES employees (id),
    counted_at  timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX cash_counts_day_idx ON cash_counts (day, counted_at);
