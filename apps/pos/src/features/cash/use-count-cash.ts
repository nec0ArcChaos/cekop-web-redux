import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import type { CashCount } from "@cerita-kopi/ui/cash.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { saveCount } from "../outbox/storage.ts";
import { dayOf, timeNow, todayQuery } from "../outbox/today.ts";
import { waitingCountsQuery } from "../outbox/use-outbox.ts";

/** Saves a count on this device. The outbox sends it to the server. */
export function useCountCash(day: string) {
  const queryClient = useQueryClient();
  const { id, name } = useUser();

  return useMutation({
    mutationFn: async (count: Pick<CashCount, "kind" | "amount" | "note">) => {
      const at = timeNow(queryClient.getQueryData(todayQuery.queryKey));
      // The page can stay open past the end of the day.
      if (dayOf(at) !== day) {
        throw new Error(
          "Harinya sudah berganti, jadi kas kemarin tidak bisa dihitung lagi.",
        );
      }
      await saveCount({
        ...count,
        id: crypto.randomUUID(),
        by: { id, name },
        at,
      });
      await queryClient.invalidateQueries({
        queryKey: waitingCountsQuery.queryKey,
      });
    },
  });
}
