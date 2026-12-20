-- +goose Up
-- The POS keeps orders while there is no internet. Someone else can be logged
-- in there by the time they are sent.
ALTER TABLE orders ADD COLUMN sent_by bigint REFERENCES employees (id);
UPDATE orders SET sent_by = made_by;
ALTER TABLE orders ALTER COLUMN sent_by SET NOT NULL;
