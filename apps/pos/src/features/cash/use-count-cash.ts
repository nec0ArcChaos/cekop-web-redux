import type { CashCount } from "@cerita-kopi/ui/cash.ts";
import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { dayOf } from "../../lib/day.ts";
import { useAccount } from "../accounts/session.ts";
import { countsQuery, saveCount } from "./counts.ts";

/** Keeps a count of the drawer of a day. */
export function useCountCash(day: string) {
  const queryClient = useQueryClient();
  const { id, name } = useAccount();

  return useMutation({
    mutationFn: async (count: Pick<CashCount, "kind" | "amount" | "note">) => {
      const at = new Date();
      // The page can stay open past the end of the day.
      if (dayOf(at) !== day) {
        throw new Refusal(
          "Harinya sudah berganti, jadi kas kemarin tidak bisa dihitung lagi.",
        );
      }
      await saveCount({
        ...count,
        id: crypto.randomUUID(),
        day,
        by: { id, name },
        at,
      });
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: countsQuery(day).queryKey }),
  });
}
