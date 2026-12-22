import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { queryOptions } from "@tanstack/react-query";
import { dayOf } from "../../lib/day.ts";
import { emptyOrder } from "../order/order.ts";
import type { Cancellation, PaidOrder } from "../payment/payment.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";

/** The orders of a day, the latest first. */
export const ordersQuery = (day: string) =>
  queryOptions({
    queryKey: ["orders", day],
    queryFn: () => listOrders(day),
  });

export const listOrders = (day: string) =>
  withStorage(async (storage) =>
    (await storage.getAllFromIndex("orders", "day", day)).sort(
      (a, b) => b.madeAt.getTime() - a.madeAt.getTime(),
    ),
  );

/**
 * Keeps a paid order, with the next number of its day. The order leaves the
 * screen in the same step, so it cannot be paid twice if the app closes halfway.
 */
export const savePaid = (paid: Omit<PaidOrder, "number" | "day">) =>
  withStorage((storage) =>
    inOneStep(storage, ["orders", "state"], async (step) => {
      const orders = step.objectStore("orders");
      const day = dayOf(paid.madeAt);
      const numbers = (await orders.index("day").getAll(day)).map(
        ({ number }) => number,
      );
      const saved: PaidOrder = {
        ...paid,
        day,
        number: 1 + Math.max(0, ...numbers),
      };
      await orders.add(saved);
      await step
        .objectStore("state")
        .put({ order: emptyOrder, paid: saved }, "till");
      return saved;
    }),
  );

export const saveCancellation = (id: string, cancellation: Cancellation) =>
  withStorage((storage) =>
    inOneStep(storage, ["orders"], async (step) => {
      const order = await step.objectStore("orders").get(id);
      if (!order) throw new Refusal("Pesanan ini tidak ada.");
      if (order.cancellation) return;
      // The page can stay open past the end of the day.
      if (dayOf(cancellation.at) !== order.day)
        throw new Refusal(
          "Pesanan ini dari hari sebelumnya, jadi sudah tidak bisa dibatalkan.",
        );
      await step.objectStore("orders").put({ ...order, cancellation });
    }),
  );
