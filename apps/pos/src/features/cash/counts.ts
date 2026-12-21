import { api, call } from "@cerita-kopi/api";
import { toCashCount, type CashCount } from "@cerita-kopi/ui/cash.ts";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { WaitingCount } from "../outbox/storage.ts";

/** What the server has of today. */
export const countsQuery = queryOptions({
  queryKey: ["cash-counts"],
  queryFn: async (): Promise<CashCount[]> =>
    (await call(api.GET("/cash-counts"))).map(toCashCount),
});

/** Keeps it in sight if there is no internet to ask for the list again. */
export function addToCounts(queryClient: QueryClient, sent: WaitingCount) {
  queryClient.setQueryData(countsQuery.queryKey, (known = []) => [
    ...known.filter(({ id }) => id !== sent.id),
    { ...sent, by: sent.by.name },
  ]);
}
