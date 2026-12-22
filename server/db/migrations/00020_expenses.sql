-- +goose Up
-- What the café and the reservations spend, such as ingredients, water,
-- electricity and salaries. There are no recipes or stock: an ingredient is an
-- expense like any other.

CREATE TABLE expense_categories (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text        NOT NULL CHECK (name <> ''),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX expense_categories_name_idx ON expense_categories (lower(name));

INSERT INTO expense_categories (name) VALUES
    ('Bahan baku'), ('Air'), ('Listrik'), ('Gaji'), ('Sewa'), ('Lainnya');

-- An expense that was wrong is cancelled with a reason instead of deleted, like
-- a day of sales.
CREATE TABLE expenses (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    day           date        NOT NULL,
    -- Which part of the business pays it.
    unit          text        NOT NULL CHECK (unit IN ('cafe', 'reservations')),
    category_id   bigint      NOT NULL REFERENCES expense_categories (id),
    description   text        NOT NULL,
    amount        bigint      NOT NULL CHECK (amount > 0),
    added_by      bigint      NOT NULL REFERENCES employees (id),
    added_at      timestamptz NOT NULL DEFAULT now(),
    cancelled_by  bigint      REFERENCES employees (id),
    cancelled_at  timestamptz,
    cancel_reason text,
    version       integer     NOT NULL DEFAULT 1,
    CONSTRAINT expenses_cancelled CHECK (num_nulls(cancelled_by, cancelled_at, cancel_reason) IN (0, 3))
);

CREATE INDEX expenses_day_idx ON expenses (day);
CREATE INDEX expenses_category_id_idx ON expenses (category_id);
