import { meQuery } from "@cerita-kopi/ui/auth/session.ts";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { addToCounts, countsQuery } from "../cash/counts.ts";
import { addToHistory, ordersQuery } from "../history/orders.ts";
import { sendWaiting } from "./send.ts";
import { listWaiting, listWaitingCounts } from "./storage.ts";
import { todayQuery } from "./today.ts";

const RETRY_AFTER = 15_000;

/** The paid orders that the server does not have yet. */
export const waitingQuery = queryOptions({
  queryKey: ["waiting"],
  queryFn: listWaiting,
});

/** The cash counts that the server does not have yet. */
export const waitingCountsQuery = queryOptions({
  queryKey: ["waiting-counts"],
  queryFn: listWaitingCounts,
});

/** Sends orders and cash counts as soon as they are there, and keeps trying without internet. */
export function useOutbox() {
  const queryClient = useQueryClient();
  const { data: orders = [] } = useQuery(waitingQuery);
  const { data: counts = [] } = useQuery(waitingCountsQuery);
  useQuery(todayQuery);
  // Riwayat and Kas need these without internet, also if nobody has opened them
  // yet.
  useQuery(ordersQuery);
  useQuery(countsQuery);
  // Stays there while it tries again, so that the message does not flicker.
  const [failure, setFailure] = useState<Error | null>(null);

  const { mutate, isPending, isError } = useMutation({
    mutationFn: (options: { again: boolean }) =>
      sendWaiting(options, {
        onOrder: (order) => addToHistory(queryClient, order),
        onCount: (count) => addToCounts(queryClient, count),
      }),
    onSuccess: (refusals) => {
      setFailure(null);
      // It can be about what someone is no longer allowed to do.
      if (refusals)
        queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
    },
    onError: setFailure,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: todayQuery.queryKey });
      return Promise.all(
        [waitingQuery, waitingCountsQuery].map(({ queryKey }) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });

  const unsent = [...orders, ...counts].some(({ refused }) => !refused);
  useEffect(() => {
    if (!unsent || isPending) return;
    const send = () => mutate({ again: false });
    const timer = setTimeout(send, isError ? RETRY_AFTER : 0);
    window.addEventListener("online", send);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", send);
    };
  }, [unsent, isPending, isError, mutate]);

  return {
    /** Only what did not get through. The rest is on its way. */
    stuck: failure
      ? { orders, counts }
      : { orders: orders.filter(isRefused), counts: counts.filter(isRefused) },
    isPending,
    failure,
    sendAgain: () => mutate({ again: true }),
  };
}

const isRefused = ({ refused }: { refused?: string }) => Boolean(refused);
