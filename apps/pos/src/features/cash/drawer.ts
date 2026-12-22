import { calculate } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { compareCash, type CashOrder } from "./cash.ts";
import { toCashCount, type CashRecord } from "./counts.ts";

/** What should be in the drawer on a day, and what was counted. */
export const drawerOf = (counts: CashRecord[], orders: PaidOrder[]) =>
  compareCash(counts.map(toCashCount), orders.filter(isCash).map(toCashOrder));

const isCash = ({ payment }: PaidOrder) => payment.method === "cash";

const toCashOrder = (paid: PaidOrder): CashOrder => ({
  total: calculate(paid.order).total,
  paidAt: paid.madeAt,
  cancelledAt: paid.cancellation?.at,
});
