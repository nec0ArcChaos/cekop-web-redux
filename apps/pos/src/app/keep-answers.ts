import { meQuery } from "@cerita-kopi/ui/auth/session.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import {
  hashKey,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { countsQuery } from "../features/cash/counts.ts";
import { ordersQuery } from "../features/history/orders.ts";
import {
  readAnswer,
  removeAnswer,
  saveAnswer,
} from "../features/outbox/storage.ts";
import { todayQuery } from "../features/outbox/today.ts";

/**
 * What the POS cannot open or sell without. The name is also where it is kept,
 * so give it another one when the answer changes shape.
 */
const answers: { name: string; queryKey: QueryKey }[] = [
  { name: "me", queryKey: meQuery.queryKey },
  { name: "menu", queryKey: menuQuery.queryKey },
  { name: "today", queryKey: todayQuery.queryKey },
  { name: "orders", queryKey: ordersQuery.queryKey },
  { name: "cash-counts", queryKey: countsQuery.queryKey },
];

/**
 * Keeps the latest answers of the server on this device, so that the app also
 * starts without internet. It still asks for new ones right away.
 */
export async function keepAnswers(queryClient: QueryClient) {
  await Promise.all(
    answers.map(async ({ name, queryKey }) => {
      // If the storage does not work, the app can still ask the server.
      const kept = await readAnswer(name).catch(() => undefined);
      if (kept) queryClient.setQueryData(queryKey, kept, { updatedAt: 0 });
    }),
  );

  queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    const { queryHash, state } = event.query;
    const answer = answers.find(
      ({ queryKey }) => hashKey(queryKey) === queryHash,
    );
    if (!answer) return;
    // Nobody is logged in any more.
    const kept =
      state.data === null
        ? removeAnswer(answer.name)
        : saveAnswer(answer.name, state.data);
    kept.catch(() => {});
  });
}

/** Without this, the app would open for them again while there is no internet. */
export const forgetUser = () => removeAnswer("me").catch(() => {});
