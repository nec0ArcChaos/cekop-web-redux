import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { saveCancellation } from "../outbox/storage.ts";
import { dayOf, timeNow, todayQuery } from "../outbox/today.ts";
import { waitingQuery } from "../outbox/use-outbox.ts";
import type { PastOrder } from "../payment/payment.ts";

/**
 * Saves on this device that an order is cancelled. The outbox tells the server,
 * as it does with the orders themselves.
 */
export function useCancelOrder(order: PastOrder) {
  const queryClient = useQueryClient();
  const { id, name } = useUser();

  return useMutation({
    mutationFn: async (reason: string) => {
      const at = timeNow(queryClient.getQueryData(todayQuery.queryKey));
      // The page can stay open past the end of the day. The server would refuse
      // it then.
      if (dayOf(at) !== dayOf(order.madeAt)) {
        throw new Error(
          "Pesanan ini sudah dari hari sebelumnya, jadi cuma bisa dibatalkan di back office.",
        );
      }
      await saveCancellation(order, { by: { id, name }, at, reason });
      await queryClient.invalidateQueries({ queryKey: waitingQuery.queryKey });
    },
  });
}
