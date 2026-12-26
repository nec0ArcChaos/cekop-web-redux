import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "../accounts/session.ts";
import { nothingMade } from "../checker/progress.ts";
import { savePaid } from "../history/orders.ts";
import type { Order } from "../order/order.ts";
import type { Payment } from "./payment.ts";

/** Keeps a paid order on this device, with the next number of the day. */
export function usePay() {
  const queryClient = useQueryClient();
  const { id, name } = useAccount();

  return useMutation({
    mutationFn: ({ order, payment }: { order: Order; payment: Payment }) =>
      savePaid({
        id: crypto.randomUUID(),
        cashier: { id, name },
        madeAt: new Date(),
        order,
        payment,
        progress: nothingMade,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}
