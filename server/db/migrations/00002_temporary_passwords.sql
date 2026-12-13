-- +goose Up
-- True until employees have chosen a password of their own.
ALTER TABLE employees
    ADD COLUMN password_temporary boolean NOT NULL DEFAULT false;
