import type { MenuChoice } from "../menu/menu.ts";

export type Service = "dine_in" | "takeaway";

/** Off the whole order. An amount is in rupiah. */
export type Discount = { kind: "percent" | "amount"; value: number };

export type OrderItem = {
  /** The code of the menu, such as M-0012. */
  code: string;
  name: string;
  price: number;
  quantity: number;
};

export type Order = {
  items: OrderItem[];
  customerName: string;
  /** As staff typed it, for sending the receipt. */
  customerPhone?: string;
  service: Service;
  discount?: Discount;
};

/**
 * Makes the next order from the latest one. Two quick taps can come before the
 * screen has changed, and both have to count.
 */
export type OrderUpdate = (latest: Order) => Order;

export const emptyOrder: Order = {
  items: [],
  customerName: "",
  service: "dine_in",
};

/** Of one menu item in an order. */
export const MOST_OF_ONE = 999;

export function addItem(items: OrderItem[], choice: MenuChoice): OrderItem[] {
  if (items.some(({ code }) => code === choice.code)) {
    return changeQuantity(items, choice.code, 1);
  }
  const { code, name, price } = choice;
  return [...items, { code, name, price, quantity: 1 }];
}

/** Takes it off the order when none are left. */
export const changeQuantity = (
  items: OrderItem[],
  code: string,
  change: 1 | -1,
) => withQuantity(items, code, (quantity) => quantity + change);

/** As typed in by staff. */
export const setQuantity = (
  items: OrderItem[],
  code: string,
  quantity: number,
) => withQuantity(items, code, () => quantity);

function withQuantity(
  items: OrderItem[],
  code: string,
  next: (quantity: number) => number,
): OrderItem[] {
  return items
    .map((item) =>
      item.code === code
        ? { ...item, quantity: Math.min(next(item.quantity), MOST_OF_ONE) }
        : item,
    )
    .filter(({ quantity }) => quantity > 0);
}

/** Whether there is anything on the screen to lose. */
export const isStarted = ({ items, customerName, customerPhone }: Order) =>
  items.length > 0 || Boolean(customerName || customerPhone);

export const countItems = (items: OrderItem[]) =>
  items.reduce((count, { quantity }) => count + quantity, 0);

/** "2 × Latte, Panas + 1 × Tubruk" */
export const itemsLine = (items: OrderItem[]) =>
  items.map(({ name, quantity }) => `${quantity} × ${name}`).join(" + ");

/** The menu can change while someone takes an order. */
export function withLatestPrices(
  items: OrderItem[],
  menu: MenuChoice[],
): OrderItem[] {
  return items.map((item) => {
    const latest = menu.find(({ code }) => code === item.code);
    if (!latest || latest.price === 0) return item;
    return { ...item, name: latest.name, price: latest.price };
  });
}

/** What the customer has to pay, in rupiah. */
export function calculate({ items, discount }: Order) {
  const subtotal = items.reduce(
    (sum, { price, quantity }) => sum + price * quantity,
    0,
  );
  const off = discount ? discountOn(subtotal, discount) : 0;
  return { subtotal, discount: off, total: subtotal - off };
}

/**
 * A percentage is rounded up to a whole Rp 100, the smallest amount that people
 * can still pay in cash.
 */
function discountOn(subtotal: number, { kind, value }: Discount): number {
  const off =
    kind === "percent" ? Math.ceil((subtotal * value) / 10_000) * 100 : value;
  return Math.min(off, subtotal);
}

export const percentOf = (discount: Discount | undefined) =>
  discount?.kind === "percent" ? discount.value : undefined;
