import type { User } from "@cerita-kopi/api";
import { calculate, type Order } from "../order/order.ts";

export type Payment = { method: "cash"; received: number } | { method: "qris" };

/** The customer has paid, so it no longer changes. */
export type PaidOrder = {
  /** Made here, so that the server recognizes an order that is sent again. */
  id: string;
  /** Starts at 1 every day. */
  number: number;
  /** Who took it. Someone else can be logged in once it is sent. */
  cashier: Employee;
  madeAt: Date;
  order: Order;
  payment: Payment;
};

type Employee = Pick<User, "id" | "name">;

/** Why an order no longer counts. */
export type Cancellation = { by: Employee; at: Date; reason: string };

/** The server only tells the names of who did what. */
export type PastOrder = Omit<PaidOrder, "cashier"> & {
  cashier: Pick<Employee, "name">;
  cancellation?: Omit<Cancellation, "by"> & { by: Pick<Employee, "name"> };
};

/** "Pesanan 7, Rina" */
export function nameOf({ number, order }: PastOrder): string {
  const customer = order.customerName.trim();
  return `Pesanan ${number}${customer && `, ${customer}`}`;
}

/** What the customer gets back, in rupiah. */
export const changeOf = ({ order, payment }: PastOrder) =>
  payment.method === "cash" ? payment.received - calculate(order).total : 0;

const notes = [10_000, 20_000, 50_000, 100_000];

/** What customers are likely to hand over if they do not have the exact amount. */
export function likelyAmounts(total: number): number[] {
  const amounts = notes.map((note) => Math.ceil(total / note) * note);
  return [...new Set(amounts)].filter((amount) => amount > total);
}
