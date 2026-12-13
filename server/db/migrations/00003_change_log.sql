-- +goose Up
-- Who changed what. Rows are only added, never changed or removed.
CREATE TABLE change_log (
    id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id bigint      NOT NULL REFERENCES employees (id),
    -- What was done and to which row, such as 'employee.added' and that
    -- employee's id. What is in the details depends on the action.
    action      text        NOT NULL,
    subject_id  bigint      NOT NULL,
    details     jsonb       NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
