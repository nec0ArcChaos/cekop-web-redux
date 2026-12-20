import { api, call, type Order as SavedOrder } from "@cerita-kopi/api";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { Discount } from "../order/order.ts";
import type { PastOrder } from "../payment/payment.ts";

/** What the server has of today, in any order. */
export const ordersQuery = queryOptions({
  queryKey: ["orders", "list"],
  queryFn: async (): Promise<PastOrder[]> =>
    (await call(api.GET("/orders"))).map(toPastOrder),
});

/**
 * Adds what the server has just received, so that it stays in sight if there is
 * no internet to ask for the list again.
 */
export function addToHistory(queryClient: QueryClient, sent: PastOrder) {
  queryClient.setQueryData(ordersQuery.queryKey, (known = []) => [
    ...known.filter(({ id }) => id !== sent.id),
    sent,
  ]);
}

function toPastOrder(saved: SavedOrder): PastOrder {
  const { id, number, madeBy, madeAt, items, cancellation } = saved;
  const { customerName, service, payment, cashReceived = 0 } = saved;
  return {
    id,
    number,
    cashier: { name: madeBy },
    madeAt: new Date(madeAt),
    order: {
      items: items.map(({ variantId, product, variant, quantity, price }) => ({
        id: variantId,
        name: itemName(product, variant),
        quantity,
        price,
      })),
      customerName,
      service,
      discount: discountOf(saved),
    },
    payment:
      payment === "cash"
        ? { method: payment, received: cashReceived }
        : { method: payment },
    cancellation: cancellation && {
      by: { name: cancellation.by },
      at: new Date(cancellation.at),
      reason: cancellation.reason,
    },
  };
}

function discountOf({
  discount,
  discountPercent,
}: SavedOrder): Discount | undefined {
  if (discountPercent) return { kind: "percent", value: discountPercent };
  return discount > 0 ? { kind: "amount", value: discount } : undefined;
}
