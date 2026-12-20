import { useQuery } from "@tanstack/react-query";
import { dayOf, timeNow, todayQuery } from "../outbox/today.ts";
import { waitingQuery } from "../outbox/use-outbox.ts";
import type { PastOrder } from "../payment/payment.ts";
import { ordersQuery } from "./orders.ts";

/** `unsent` if the server does not have it, or its cancellation, yet. */
export type HistoryOrder = PastOrder & { unsent?: boolean };

/** The orders of today, the latest first. It also works without internet. */
export function useHistory() {
  const saved = useQuery({ ...ordersQuery, refetchInterval: 30_000 });
  const waiting = useQuery(waitingQuery);
  const { data: today } = useQuery(todayQuery);

  const orders = new Map<string, HistoryOrder>();
  for (const order of saved.data ?? []) orders.set(order.id, order);
  for (const order of waiting.data ?? [])
    orders.set(order.id, { ...order, unsent: true });

  // What is kept on this device can still be from yesterday.
  const day = dayOf(timeNow(today));
  return {
    orders: [...orders.values()]
      .filter(({ madeAt }) => dayOf(madeAt) === day)
      .sort((a, b) => b.madeAt.getTime() - a.madeAt.getTime()),
    isPending: saved.isPending || waiting.isPending,
    /** Whether orders of another device can be missing. */
    incomplete: saved.isError,
  };
}
