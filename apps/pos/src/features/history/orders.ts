import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { queryOptions } from "@tanstack/react-query";
import { dayOf } from "../../lib/day.ts";
import { emptyOrder } from "../order/order.ts";
import type { Cancellation, PaidOrder } from "../payment/payment.ts";
import { inOneStep, withStorage, type Step } from "../storage/storage.ts";

/** The orders of a day, the latest first. */
export const ordersQuery = (day: string) =>
  queryOptions({
    queryKey: ["orders", day],
    queryFn: () => listOrders(day),
  });

export const listOrders = (day: string) =>
  withStorage(async (storage) =>
    (await storage.where("orders", "day", day)).sort(
      (a, b) => b.madeAt.getTime() - a.madeAt.getTime(),
    ),
  );

/** Open bills and paid orders share the numbers of a day, which start at 1. */
export async function nextNumber(step: Step, day: string): Promise<number> {
  const numbers = [
    ...(await step.where("orders", "day", day)),
    ...(await step.where("bills", "day", day)),
  ].map(({ number }) => number);
  return 1 + Math.max(0, ...numbers);
}

/**
 * Keeps a paid order, with the next number of its day. The order leaves the
 * screen in the same step, so it cannot be paid twice if the app closes halfway.
 */
export const savePaid = (paid: Omit<PaidOrder, "number" | "day">) =>
  inOneStep(async (step) => {
    const day = dayOf(paid.madeAt);
    const number = await nextNumber(step, day);
    const saved: PaidOrder = { ...paid, day, number };
    await step.add("orders", saved);
    await step.setState("till", { order: emptyOrder, paid: saved });
    return saved;
  });

export const saveCancellation = (id: string, cancellation: Cancellation) =>
  inOneStep(async (step) => {
    const order = await step.get("orders", id);
    if (!order) throw new Refusal("Pesanan ini tidak ada.");
    if (order.cancellation) return;
    // The page can stay open past the end of the day.
    if (dayOf(cancellation.at) !== order.day)
      throw new Refusal(
        "Pesanan ini dari hari sebelumnya, jadi sudah tidak bisa dibatalkan.",
      );
    await step.put("orders", { ...order, cancellation });
  });
