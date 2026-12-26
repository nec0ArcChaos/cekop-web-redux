import { isBill, type Bill } from "../bills/bill.ts";
import type { OrderItem } from "../order/order.ts";
import type { PaidOrder, Person } from "../payment/payment.ts";

/** What is ready of an order. */
export type Progress = {
  /** How many of each menu code. */
  made: Pick<OrderItem, "code" | "quantity">[];
  /** Who confirmed it, and when. */
  by?: Person;
  at?: Date;
};

export const nothingMade: Progress = { made: [] };

export const allMade = (items: OrderItem[], by: Person): Progress => ({
  made: items.map(({ code, quantity }) => ({ code, quantity })),
  by,
  at: new Date(),
});

export const madeOf = ({ made }: Progress = nothingMade, code: string) =>
  made.find((one) => one.code === code)?.quantity ?? 0;

/** Marks one item as ready, with how many there are now, or takes that back. */
export const withItem = (
  { made }: Progress,
  { code, quantity }: OrderItem,
  ready: boolean,
  by: Person,
): Progress => ({
  made: [
    ...made.filter((one) => one.code !== code),
    ...(ready ? [{ code, quantity }] : []),
  ],
  by,
  at: new Date(),
});

/** What goes off a bill and comes back later has to be made again. */
export const withoutRemoved = (
  progress: Progress,
  items: OrderItem[],
): Progress => ({
  ...progress,
  made: items
    .map(({ code, quantity }) => ({
      code,
      quantity: Math.min(quantity, madeOf(progress, code)),
    }))
    .filter(({ quantity }) => quantity > 0),
});

const leftToMake = ({ order, progress }: Bill | PaidOrder): OrderItem[] =>
  order.items
    .map((item) => ({
      ...item,
      quantity: item.quantity - madeOf(progress, item.code),
    }))
    .filter(({ quantity }) => quantity > 0);

/**
 * What the customer added to an open bill after the rest was ready. Nothing
 * when the whole order still has to be made.
 */
export const addedLater = (shown: Bill | PaidOrder) =>
  shown.progress?.made.length ? leftToMake(shown) : [];

/** Paid orders from before there was a checker count as ready. */
export const isReady = (shown: Bill | PaidOrder) =>
  (!shown.progress && !isBill(shown)) || leftToMake(shown).length === 0;
