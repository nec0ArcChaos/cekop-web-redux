import { api, ApiError, call, type OrderInput } from "@cerita-kopi/api";
import { calculate, percentOf } from "../order/order.ts";
import type { PaidOrder, PastOrder } from "../payment/payment.ts";
import {
  listWaiting,
  removeSent,
  saveRefusal,
  type WaitingOrder,
} from "./storage.ts";

const TIMEOUT = 20_000;

/**
 * Sends the orders that are waiting on this device. One that arrived without us
 * hearing about it is sent again, and the server then keeps the first. Returns
 * whether the server refused any.
 */
export async function sendWaiting(
  { again }: { again: boolean },
  onSent: (order: PastOrder) => void,
) {
  let refusals = false;
  let failure: ApiError | undefined;

  for (const order of await listWaiting()) {
    if (order.refused && !again) continue;
    try {
      await send(order);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (isRefusal(error)) {
        await saveRefusal(order, error.message);
        refusals = true;
        continue;
      }
      // That can be about this order only. Otherwise, the rest would fail too.
      if (error.status !== 500) throw error;
      failure = error;
      continue;
    }
    onSent(order);
    await removeSent(order);
  }
  if (failure) throw failure;
  return refusals;
}

async function send(order: WaitingOrder) {
  const params = { path: { id: order.id } };
  if (!order.sent) {
    await call(
      api.PUT("/orders/{id}", {
        params,
        body: toInput(order),
        signal: AbortSignal.timeout(TIMEOUT),
      }),
    );
  }
  if (order.cancellation) {
    const { by, at, reason } = order.cancellation;
    await call(
      api.PUT("/orders/{id}/cancellation", {
        params,
        body: { by: by.id, at: at.toISOString(), reason },
        signal: AbortSignal.timeout(TIMEOUT),
      }),
    );
  }
}

/** Whether it is about the order, and not about who is logged in or how busy it is. */
const isRefusal = ({ status }: ApiError) =>
  status >= 400 && status < 500 && ![401, 408, 429].includes(status);

function toInput(paid: PaidOrder): OrderInput {
  const { number, cashier, madeAt, order, payment } = paid;
  const { items, customerName, service } = order;
  const { discount, total } = calculate(order);
  return {
    number,
    madeBy: cashier.id,
    madeAt: madeAt.toISOString(),
    customerName,
    service,
    items: items.map(({ id, quantity, price }) => ({
      variantId: id,
      quantity,
      price,
    })),
    discount,
    discountPercent: percentOf(order.discount),
    total,
    payment: payment.method,
    cashReceived: payment.method === "cash" ? payment.received : undefined,
  };
}
