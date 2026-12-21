import { openDB } from "idb";
import { expect, test } from "vitest";
import { emptyOrder } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";
import {
  listWaiting,
  listWaitingCounts,
  removeSent,
  saveCancellation,
  savePaid,
  saveRefusal,
} from "./storage.ts";

const paid: PaidOrder = {
  id: "0193e1a0-0000-7000-8000-000000000001",
  number: 7,
  cashier: { id: 2, name: "Sari" },
  madeAt: new Date("2026-12-19T12:00:00Z"),
  order: emptyOrder,
  payment: { method: "qris" },
};
const cancellation = {
  by: { id: 3, name: "Bayu" },
  at: new Date("2026-12-19T12:05:00Z"),
  reason: "Salah pesan",
};

// The order is on its way during all of these.
test("keeps a cancellation when the order arrives", async () => {
  await savePaid(paid);
  const [onItsWay] = await listWaiting();
  await saveCancellation(paid, cancellation);
  await removeSent(onItsWay);
  const [left] = await listWaiting();
  expect(left).toMatchObject({ sent: true, cancellation });

  await removeSent(left);
  expect(await listWaiting()).toEqual([]);
});

test("keeps a cancellation when the order is refused", async () => {
  await savePaid(paid);
  const [onItsWay] = await listWaiting();
  await saveCancellation(paid, cancellation);
  await saveRefusal(onItsWay, "Menu ini tidak dikenal.");
  const [left] = await listWaiting();
  expect(left).toMatchObject({
    cancellation,
    refused: "Menu ini tidak dikenal.",
  });
  expect(left.sent).toBeUndefined();
});

test("keeps what an older version of the app saved", async () => {
  const old = await openDB("pos", 1, {
    upgrade(storage) {
      storage.createObjectStore("answers");
      storage.createObjectStore("till");
      storage.createObjectStore("waiting", { keyPath: "id" });
    },
  });
  await old.put("waiting", paid);
  old.close();

  expect(await listWaiting()).toEqual([paid]);
  expect(await listWaitingCounts()).toEqual([]);
});
