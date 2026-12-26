import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { queryOptions } from "@tanstack/react-query";
import { dayOf } from "../../lib/day.ts";
import { nothingMade } from "../checker/progress.ts";
import { nextNumber } from "../history/orders.ts";
import { emptyOrder } from "../order/order.ts";
import type { Cancellation, PaidOrder } from "../payment/payment.ts";
import { inOneStep, withStorage, type Step } from "../storage/storage.ts";
import { isCancelled, type Bill } from "./bill.ts";

/** The open bills and the cancelled ones, the oldest first. */
export const billsQuery = queryOptions({
  queryKey: ["bills"],
  queryFn: () =>
    withStorage(async (storage) =>
      (await storage.all("bills")).sort(
        (a, b) => a.openedAt.getTime() - b.openedAt.getTime(),
      ),
    ),
});

export const billQuery = (id: string) =>
  queryOptions({
    queryKey: ["bill", id],
    queryFn: async () =>
      (await withStorage((storage) => storage.get("bills", id))) ?? null,
    // Read every time the page opens. After that, the page knows better.
    staleTime: Infinity,
    refetchOnMount: "always",
  });

/** The order leaves the till in the same step, so it is never in both. */
export const openBill = (opened: Omit<Bill, "number" | "day">) =>
  inOneStep(async (step) => {
    const day = dayOf(opened.openedAt);
    const bill: Bill = { ...opened, day, number: await nextNumber(step, day) };
    await step.add("bills", bill);
    await step.setState("till", { order: emptyOrder });
    return bill;
  });

export type BillChange = Required<Pick<Bill, "order" | "progress">>;

export const changeBill = (id: string, change: BillChange) =>
  inOneStep(async (step) =>
    step.put("bills", { ...(await getOpen(step, id)), ...change }),
  );

/**
 * The sale counts for the day that the money comes in. On a later day than the
 * bill is from, it takes the next number of that day.
 */
export const payBill = (
  id: string,
  paid: Pick<PaidOrder, "cashier" | "madeAt" | "order" | "payment">,
) =>
  inOneStep(async (step) => {
    const bill = await getOpen(step, id);
    const day = dayOf(paid.madeAt);
    const number = day === bill.day ? bill.number : await nextNumber(step, day);
    const { progress = nothingMade } = bill;
    const saved: PaidOrder = { ...paid, id, day, number, progress };
    await step.add("orders", saved);
    await step.remove("bills", id);
    // This receipt takes the place of the last one, but not of an order.
    if ((await step.state("till"))?.paid)
      await step.setState("till", { order: emptyOrder });
    return saved;
  });

export const cancelBill = (id: string, cancellation: Cancellation) =>
  inOneStep(async (step) =>
    step.put("bills", { ...(await getOpen(step, id)), cancellation }),
  );

async function getOpen(step: Step, id: string): Promise<Bill> {
  const bill = await step.get("bills", id);
  if (!bill || isCancelled(bill))
    throw new Refusal("Open bill ini sudah dibayar atau dibatalkan.");
  return bill;
}
