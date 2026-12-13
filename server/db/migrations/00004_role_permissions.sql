-- +goose Up
-- What employees with this role may do, see internal/auth/permissions.go. The
-- owner's role has none here, because owners may do everything.
ALTER TABLE roles
    ADD COLUMN permissions text[] NOT NULL DEFAULT '{}';
