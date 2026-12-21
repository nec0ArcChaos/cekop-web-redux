import { api, ApiError, call, type OrderInput } from "@cerita-kopi/api";
import { calculate, percentOf } from "../order/order.ts";
import type { PaidOrder, PastOrder } from "../payment/payment.ts";
import {
  listWaiting,
  listWaitingCounts,
  removeSent,
  removeSentCount,
  saveCount,
  saveRefusal,
  type WaitingCount,
  type WaitingOrder,
} from "./storage.ts";

const TIMEOUT = 20_000;

/** Something that is waiting on this device. */
type Parcel = {
  refused?: string;
  send: () => Promise<void>;
  onRefused: (reason: string) => Promise<unknown>;
  onSent: () => Promise<unknown>;
};

type Receivers = {
  onOrder: (order: PastOrder) => void;
  onCount: (count: WaitingCount) => void;
};

/**
 * Sends the orders and cash counts that are waiting on this device. One that
 * arrived without us hearing about it is sent again, and the server then keeps
 * the first. Returns whether the server refused any.
 */
export async function sendWaiting(
  { again }: { again: boolean },
  receivers: Receivers,
) {
  let refusals = false;
  let failure: ApiError | undefined;

  for (const parcel of await listParcels(receivers)) {
    if (parcel.refused && !again) continue;
    try {
      await parcel.send();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (isRefusal(error)) {
        await parcel.onRefused(error.message);
        refusals = true;
        continue;
      }
      // That can be about this one only. Otherwise, the rest would fail too.
      if (error.status !== 500) throw error;
      failure = error;
      continue;
    }
    await parcel.onSent();
  }
  if (failure) throw failure;
  return refusals;
}

async function listParcels({ onOrder, onCount }: Receivers): Promise<Parcel[]> {
  const orders = (await listWaiting()).map((order) => ({
    refused: order.refused,
    send: () => sendOrder(order),
    onRefused: (reason: string) => saveRefusal(order, reason),
    onSent: () => {
      onOrder(order);
      return removeSent(order);
    },
  }));
  const counts = (await listWaitingCounts()).map((count) => ({
    refused: count.refused,
    send: () => sendCount(count),
    onRefused: (refused: string) => saveCount({ ...count, refused }),
    onSent: () => {
      onCount(count);
      return removeSentCount(count);
    },
  }));
  return [...orders, ...counts];
}

async function sendCount({ id, kind, amount, note, by, at }: WaitingCount) {
  await call(
    api.PUT("/cash-counts/{id}", {
      params: { path: { id } },
      body: { kind, amount, note, by: by.id, at: at.toISOString() },
      signal: AbortSignal.timeout(TIMEOUT),
    }),
  );
}

async function sendOrder(order: WaitingOrder) {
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

/** Whether it is about what we sent, and not about who is logged in or how busy it is. */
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
