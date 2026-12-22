import { compareCash, type CashOrder } from "@cerita-kopi/ui/cash.ts";
import { useQuery } from "@tanstack/react-query";
import { useToday } from "../../lib/day.ts";
import { useHistory } from "../history/use-history.ts";
import { calculate } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { countsQuery, toCashCount } from "./counts.ts";

/** The drawer of today. */
export function useCash() {
  const day = useToday();
  const history = useHistory();
  const counts = useQuery(countsQuery(day));

  return {
    ...compareCash(
      (counts.data ?? []).map(toCashCount),
      history.orders.filter(isCash).map(toCashOrder),
    ),
    day,
    isPending: history.isPending || counts.isPending,
    error: history.error ?? counts.error,
  };
}

const isCash = ({ payment }: PaidOrder) => payment.method === "cash";

const toCashOrder = (paid: PaidOrder): CashOrder => ({
  total: calculate(paid.order).total,
  paidAt: paid.madeAt,
  cancelledAt: paid.cancellation?.at,
});
