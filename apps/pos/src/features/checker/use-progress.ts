import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { useMutation } from "@tanstack/react-query";
import { useToday } from "../../lib/day.ts";
import { useBills } from "../bills/use-bill.ts";
import { useHistory } from "../history/use-history.ts";
import { useRefreshOrders } from "../history/use-refresh-orders.ts";
import { inOneStep } from "../storage/storage.ts";
import { isReady, type Progress } from "./progress.ts";

type Change = { id: string; progress: Progress };

/** Of a paid order. The page of an open bill saves its own. */
const saveProgress = ({ id, progress }: Change) =>
  inOneStep(async (step) => {
    const order = await step.get("orders", id);
    if (!order) throw new Refusal("Pesanan ini tidak ada.");
    return step.put("orders", { ...order, progress });
  });

export function useSaveProgress() {
  const refresh = useRefreshOrders();
  return useMutation({ mutationFn: saveProgress, onSuccess: refresh });
}

/** How many orders still have something to be made. */
export function useWaiting(): number {
  const { open } = useBills(useToday());
  const { orders } = useHistory();
  return [...open, ...orders].filter(
    (shown) => !shown.cancellation && !isReady(shown),
  ).length;
}
