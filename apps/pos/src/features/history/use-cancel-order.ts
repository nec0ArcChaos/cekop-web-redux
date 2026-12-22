import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "../accounts/session.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { ordersQuery, saveCancellation } from "./orders.ts";

/** The order stays in the history, marked as cancelled. */
export function useCancelOrder(order: PaidOrder) {
  const queryClient = useQueryClient();
  const { id, name } = useAccount();

  return useMutation({
    mutationFn: (reason: string) =>
      saveCancellation(order.id, {
        by: { id, name },
        at: new Date(),
        reason,
      }),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: ordersQuery(order.day).queryKey,
      }),
  });
}
