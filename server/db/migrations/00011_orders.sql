-- +goose Up
-- What customers order and pay at the POS.
CREATE TABLE orders (
    id               bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Comes from the POS, which can send an order twice if it got no answer.
    uuid             uuid        NOT NULL UNIQUE,
    -- The day it counts for, see internal/orders/orders.go.
    day              date        NOT NULL,
    -- Starts at 1 every day. The customer sees it on the receipt.
    number           integer     NOT NULL CHECK (number > 0),
    made_by          bigint      NOT NULL REFERENCES employees (id),
    made_at          timestamptz NOT NULL,
    received_at      timestamptz NOT NULL DEFAULT now(),
    customer_name    text        NOT NULL, -- empty if nobody asked, and once it is erased
    service          text        NOT NULL CHECK (service IN ('dine_in', 'takeaway')),
    -- In rupiah, off the whole order. The percentage is there if it came from one.
    discount         bigint      NOT NULL CHECK (discount >= 0),
    discount_percent integer     CHECK (discount_percent BETWEEN 1 AND 100),
    -- What the customer paid: the items without the discount.
    total            bigint      NOT NULL CHECK (total >= 0),
    payment          text        NOT NULL CHECK (payment IN ('cash', 'qris')),
    cash_received    bigint,
    CONSTRAINT orders_cash_received CHECK (
        CASE payment WHEN 'cash' THEN cash_received >= total ELSE cash_received IS NULL END
    )
);

CREATE INDEX orders_day_idx ON orders (day, number);

CREATE TABLE order_items (
    order_id   bigint  NOT NULL REFERENCES orders (id),
    variant_id bigint  NOT NULL REFERENCES product_variants (id),
    quantity   integer NOT NULL CHECK (quantity > 0),
    -- What the customer paid for one, in rupiah.
    price      bigint  NOT NULL CHECK (price > 0),
    -- What it cost in the back office when the order arrived. Another price here
    -- shows that the POS did not have the latest menu.
    menu_price bigint  NOT NULL,
    PRIMARY KEY (order_id, variant_id)
);

UPDATE roles SET permissions = permissions || '{orders,discounts}'
WHERE code = 'admin';

UPDATE roles SET permissions = array_append(permissions, 'orders')
WHERE code IN ('bartender', 'cashier');
