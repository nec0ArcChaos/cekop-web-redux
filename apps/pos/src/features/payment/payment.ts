import type { Progress } from "../checker/progress.ts";
import { calculate, type Order } from "../order/order.ts";

export type Payment = { method: "cash"; received: number } | { method: "qris" };

/** Who did something. The name is kept as it was then. */
export type Person = { id: string; name: string };

/** The customer has paid, so it no longer changes. */
export type PaidOrder = {
  id: string;
  /** Starts at 1 every day. */
  number: number;
  /** The day it counts for, see lib/day.ts. */
  day: string;
  cashier: Person;
  madeAt: Date;
  order: Order;
  payment: Payment;
  /** Orders from before there was a checker have none. */
  progress?: Progress;
  cancellation?: Cancellation;
};

/** Why an order no longer counts. */
export type Cancellation = { by: Person; at: Date; reason: string };

/** "Pesanan 7, Rina" */
export function nameOf({
  number,
  order,
}: Pick<PaidOrder, "number" | "order">): string {
  const customer = order.customerName.trim();
  return `Pesanan ${number}${customer && `, ${customer}`}`;
}

/** What the customer gets back, in rupiah. */
export const changeOf = ({ order, payment }: PaidOrder) =>
  payment.method === "cash" ? payment.received - calculate(order).total : 0;

const notes = [10_000, 20_000, 50_000, 100_000];

/** What customers are likely to hand over if they do not have the exact amount. */
export function likelyAmounts(total: number): number[] {
  const amounts = notes.map((note) => Math.ceil(total / note) * note);
  return [...new Set(amounts)].filter((amount) => amount > total);
}
