import type { CancelledBill } from "../bills/bill.ts";
import type { CashRecord } from "../cash/counts.ts";
import { drawerOf } from "../cash/drawer.ts";
import { calculate } from "../order/order.ts";
import type { Cancellation, PaidOrder } from "../payment/payment.ts";

/** How many of a menu item were sold at one price. */
export type SoldLine = {
  code: string;
  /** The name it had in the latest order. */
  name: string;
  price: number;
  quantity: number;
};

export type CancelledOrder = PaidOrder & { cancellation: Cancellation };

/** All sales of one day, which the daily receipt shows. */
export type DayReport = {
  day: string;
  /** Paid, without the cancelled ones. */
  orders: number;
  /** The most sold first. */
  items: SoldLine[];
  /** In rupiah, from here on. */
  subtotal: number;
  discount: number;
  total: number;
  cash: number;
  qris: number;
  /** The oldest first. */
  cancelled: CancelledOrder[];
  cancelledTotal: number;
  /** Closed without paying, so they were never a sale. */
  cancelledBills: CancelledBill[];
  drawer: ReturnType<typeof drawerOf>;
};

export function reportOf(
  day: string,
  orders: PaidOrder[],
  counts: CashRecord[],
  cancelledBills: CancelledBill[] = [],
): DayReport {
  const report: DayReport = {
    day,
    orders: 0,
    items: [],
    subtotal: 0,
    discount: 0,
    total: 0,
    cash: 0,
    qris: 0,
    cancelled: [],
    cancelledTotal: 0,
    cancelledBills,
    drawer: drawerOf(counts, orders),
  };
  const lines = new Map<string, SoldLine>();
  const oldestFirst = [...orders].sort(
    (a, b) => a.madeAt.getTime() - b.madeAt.getTime(),
  );
  for (const paid of oldestFirst) {
    const { subtotal, discount, total } = calculate(paid.order);
    if (isCancelled(paid)) {
      report.cancelled.push(paid);
      report.cancelledTotal += total;
      continue;
    }
    report.orders++;
    report.subtotal += subtotal;
    report.discount += discount;
    report.total += total;
    report[paid.payment.method] += total;
    for (const { code, name, price, quantity } of paid.order.items) {
      const key = `${code} ${price}`;
      const sold = lines.get(key)?.quantity ?? 0;
      lines.set(key, { code, name, price, quantity: sold + quantity });
    }
  }
  report.items = [...lines.values()].sort(
    (a, b) =>
      b.quantity - a.quantity ||
      a.name.localeCompare(b.name, "id") ||
      a.price - b.price,
  );
  return report;
}

const isCancelled = (paid: PaidOrder): paid is CancelledOrder =>
  paid.cancellation !== undefined;
