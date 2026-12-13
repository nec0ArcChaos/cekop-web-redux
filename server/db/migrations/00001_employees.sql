-- +goose Up
CREATE TABLE roles (
    id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- The code and later migrations use this to find the roles below, also after
    -- someone renames them. Roles added in the back office have none.
    code       text        UNIQUE,
    name       text        NOT NULL UNIQUE CHECK (name <> ''),
    created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO roles (code, name) VALUES
    ('owner', 'Pemilik'),
    ('admin', 'Admin'),
    ('bartender', 'Bartender'),
    ('cashier', 'Kasir');

CREATE TABLE employees (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          text        NOT NULL CHECK (name <> ''),
    username      text        NOT NULL UNIQUE CHECK (username = lower(username)),
    password_hash text        NOT NULL,
    role_id       bigint      NOT NULL REFERENCES roles (id),
    active        boolean     NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX employees_role_id_idx ON employees (role_id);

CREATE TABLE sessions (
    -- SHA-256 of the token in the cookie. The token itself is not stored.
    token_hash  bytea       PRIMARY KEY,
    employee_id bigint      NOT NULL REFERENCES employees (id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL
);

CREATE INDEX sessions_employee_id_idx ON sessions (employee_id);
