import {
  compareCash,
  type CashCount,
  type CashOrder,
} from "@cerita-kopi/ui/cash.ts";
import { useQuery } from "@tanstack/react-query";
import { useHistory } from "../history/use-history.ts";
import { calculate } from "../order/order.ts";
import { dayOf, timeNow, todayQuery } from "../outbox/today.ts";
import { waitingCountsQuery } from "../outbox/use-outbox.ts";
import type { PastOrder } from "../payment/payment.ts";
import { countsQuery } from "./counts.ts";

/** The drawer of today. It also works without internet. */
export function useCash() {
  const history = useHistory();
  const saved = useQuery({ ...countsQuery, refetchInterval: 30_000 });
  const waiting = useQuery(waitingCountsQuery);
  const { data: today } = useQuery(todayQuery);
  const day = dayOf(timeNow(today));

  const counts = new Map<string, CashCount>();
  for (const count of saved.data ?? []) counts.set(count.id, count);
  for (const count of waiting.data ?? [])
    counts.set(count.id, { ...count, by: count.by.name });

  return {
    ...compareCash(
      [...counts.values()]
        .filter(({ at }) => dayOf(at) === day)
        .sort((a, b) => a.at.getTime() - b.at.getTime()),
      history.orders.filter(isCash).map(toCashOrder),
    ),
    day,
    isPending: history.isPending || saved.isPending || waiting.isPending,
    /** Whether something of another device can be missing. */
    incomplete: history.incomplete || saved.isError,
  };
}

const isCash = ({ payment }: PastOrder) => payment.method === "cash";

const toCashOrder = (past: PastOrder): CashOrder => ({
  total: calculate(past.order).total,
  paidAt: past.madeAt,
  cancelledAt: past.cancellation?.at,
});
