import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Order } from "../order/order.ts";
import { listWaiting, savePaid } from "../outbox/storage.ts";
import { nextOrder, todayQuery } from "../outbox/today.ts";
import { waitingQuery } from "../outbox/use-outbox.ts";
import type { PaidOrder, Payment } from "./payment.ts";

/**
 * Saves a paid order on this device. That is enough to go on, because the outbox
 * sends it to the server.
 */
export function usePay() {
  const queryClient = useQueryClient();
  const { id, name } = useUser();

  return useMutation({
    mutationFn: async ({
      order,
      payment,
    }: {
      order: Order;
      payment: Payment;
    }) => {
      const { madeAt, number, today } = nextOrder(
        queryClient.getQueryData(todayQuery.queryKey),
        await listWaiting(),
      );
      const paid: PaidOrder = {
        id: crypto.randomUUID(),
        number,
        cashier: { id, name },
        madeAt,
        order,
        payment,
      };
      await savePaid(paid);
      queryClient.setQueryData(todayQuery.queryKey, today);
      queryClient.invalidateQueries({ queryKey: waitingQuery.queryKey });
      return paid;
    },
  });
}
