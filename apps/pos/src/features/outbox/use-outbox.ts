import { meQuery } from "@cerita-kopi/ui/auth/session.ts";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { addToHistory, ordersQuery } from "../history/orders.ts";
import { sendWaiting } from "./send.ts";
import { listWaiting } from "./storage.ts";
import { todayQuery } from "./today.ts";

const RETRY_AFTER = 15_000;

/** The paid orders that the server does not have yet. */
export const waitingQuery = queryOptions({
  queryKey: ["waiting"],
  queryFn: listWaiting,
});

/** Sends orders as soon as they are there, and keeps trying without internet. */
export function useOutbox() {
  const queryClient = useQueryClient();
  const { data: waiting = [] } = useQuery(waitingQuery);
  useQuery(todayQuery);
  // Riwayat needs it without internet, also if nobody has opened that yet.
  useQuery(ordersQuery);
  // Stays there while it tries again, so that the message does not flicker.
  const [failure, setFailure] = useState<Error | null>(null);

  const { mutate, isPending, isError } = useMutation({
    mutationFn: (options: { again: boolean }) =>
      sendWaiting(options, (order) => addToHistory(queryClient, order)),
    onSuccess: (refusals) => {
      setFailure(null);
      // It can be about what someone is no longer allowed to do.
      if (refusals)
        queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
    },
    onError: setFailure,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: todayQuery.queryKey });
      return queryClient.invalidateQueries({ queryKey: waitingQuery.queryKey });
    },
  });

  const unsent = waiting.some(({ refused }) => !refused);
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
    stuck: failure ? waiting : waiting.filter(({ refused }) => refused),
    isPending,
    failure,
    sendAgain: () => mutate({ again: true }),
  };
}
