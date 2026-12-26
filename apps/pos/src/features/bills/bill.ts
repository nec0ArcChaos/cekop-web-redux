import type { Order } from "../order/order.ts";
import type { Cancellation, Person } from "../payment/payment.ts";

/**
 * An order that the customer pays later, and that can still change. Once it is
 * paid, it moves to the paid orders and keeps its id.
 */
export type Bill = {
  id: string;
  /** Counts on with the paid orders of the day it was opened. */
  number: number;
  /** The day it was opened, see lib/day.ts. */
  day: string;
  openedBy: Person;
  openedAt: Date;
  order: Order;
  /** Closed without paying. */
  cancellation?: Cancellation;
};

export type CancelledBill = Bill & { cancellation: Cancellation };

export const isCancelled = (bill: Bill): bill is CancelledBill =>
  bill.cancellation !== undefined;
