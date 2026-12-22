import { queryOptions } from "@tanstack/react-query";
import { readState, saveState } from "../storage/storage.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { emptyOrder, type Order } from "./order.ts";

/** What is on the screen: an order, or the receipt of the last one. */
export type Till = { order: Order; paid?: PaidOrder };

export const readTill = async (): Promise<Till> =>
  (await readState("till")) ?? { order: emptyOrder };

export const saveTill = (till: Till) => saveState("till", till);

export const tillQuery = queryOptions({
  queryKey: ["till"],
  queryFn: readTill,
  // Read every time the page opens. After that, the page knows better.
  staleTime: Infinity,
  refetchOnMount: "always",
});
