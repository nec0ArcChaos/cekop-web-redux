import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { dayOf } from "../../lib/day.ts";
import {
  dika,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import type { Bill } from "../bills/bill.ts";
import { listOrders } from "../history/orders.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";

const now = new Date();
const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000);

const latte = { code: "M-0011", name: "Latte, Panas", price: 20_000 };
const tubruk = { code: "M-0021", name: "Tubruk", price: 12_500 };

const paid = (number: number, customerName: string): PaidOrder => ({
  id: `0193e1a0-0000-7000-8000-00000000040${number}`,
  number,
  day: dayOf(now),
  cashier: { id: dika.id, name: "Dika" },
  madeAt: minutesAgo(10 - number),
  order: {
    items: [{ ...latte, quantity: 2 }],
    customerName,
    service: "takeaway",
  },
  payment: { method: "qris" },
  progress: { made: [] },
});

const bill: Bill = {
  id: "0193e1a0-0000-7000-8000-000000000409",
  number: 9,
  day: dayOf(now),
  openedBy: { id: dika.id, name: "Dika" },
  openedAt: now,
  order: {
    items: [{ ...latte, quantity: 2 }],
    customerName: "Bayu",
    service: "dine_in",
  },
};

beforeEach(async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
  await inOneStep(async (step) => {
    await step.addAll("orders", [paid(1, "Rina"), paid(2, "Tono")]);
    await step.add("bills", bill);
  });
});

const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const follow = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("link", { name }));
const row = (name: RegExp) => screen.findByRole("link", { name });
const box = (name: RegExp) => screen.findByRole("checkbox", { name });
const check = async (name: RegExp) => userEvent.click(await box(name));

test("marks a paid order as ready, and takes that back", async () => {
  openApp("/pesanan");
  // Two paid orders and the bill.
  await screen.findByRole("link", { name: "Pesanan 3 belum jadi" });
  await row(/^Pesanan 9, Bayu Open bill Belum jadi/);
  await row(/^Pesanan 2, Tono Belum jadi/);
  await follow(/^Pesanan 1, Rina Belum jadi/);
  await tap("Tandai selesai");
  await screen.findByText(/^\d\d\.\d\d, oleh Sari$/);
  const saved = (await listOrders(dayOf(now))).find(({ number: n }) => n === 1);
  expect(saved?.progress).toEqual({
    made: [{ code: "M-0011", quantity: 2 }],
    by: { id: sari.id, name: "Sari" },
    at: expect.any(Date),
  });
  await follow("Kembali");
  await screen.findByRole("link", { name: "Pesanan 2 belum jadi" });

  // It was the wrong one.
  await follow(/^Pesanan 1, Rina Selesai/);
  await tap("Tandai belum jadi");
  await screen.findByRole("button", { name: "Tandai selesai" });
  await follow("Kembali");
  await row(/^Pesanan 1, Rina Belum jadi/);
});

test("finds orders by the name of the customer", async () => {
  openApp("/pesanan");
  const field = await screen.findByLabelText("Cari nama pelanggan");
  await userEvent.type(field, "RIN");
  await row(/^Pesanan 1, Rina/);
  expect(screen.queryByRole("link", { name: /Tono|Bayu/ })).toBeNull();
  await userEvent.clear(field);
  await userEvent.type(field, "latte");
  await screen.findByText("Tidak ada pesanan dengan nama itu.");
  await userEvent.clear(field);
  await row(/^Pesanan 2, Tono/);
});

test("shows what a customer adds to a bill after the first is ready", async () => {
  openApp("/pesanan");
  await follow(/^Pesanan 9, Bayu/);
  await check(/^Latte, Panas.*Belum jadi$/);
  await box(/^Latte, Panas.*Selesai$/);
  // It is still an open bill, with nothing left to make.
  await follow("Kembali");
  await follow(/^Pesanan 9, Bayu Open bill Selesai/);
  await tap(/^Tubruk/);
  await tap("Tambah Latte, Panas");
  await box(/^Latte, Panas.*2 dari 3 selesai$/);
  await box(/^Tubruk.*Belum jadi$/);
  await follow("Kembali");
  await screen.findByText("Perlu dibuat: 1 × Latte, Panas + 1 × Tubruk");
  await follow(/^Pesanan 9, Bayu Open bill Belum jadi/);

  // Paying does not make it ready.
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await follow(/^Pesanan 3 belum jadi/);
  await follow(/^Pesanan 9, Bayu Belum jadi/);
  await tap("Tandai selesai");
  await follow("Kembali");
  await row(/^Pesanan 9, Bayu Selesai/);
});

test("is ready once it is paid when everything was made before", async () => {
  await inOneStep((step) =>
    step.put("bills", {
      ...bill,
      order: { ...bill.order, items: [{ ...tubruk, quantity: 1 }] },
      progress: { made: [{ code: "M-0021", quantity: 1 }] },
    }),
  );
  openApp(`/pesanan/bill/${bill.id}`);
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await follow(/^Pesanan 2 belum jadi/);
  await row(/^Pesanan 9, Bayu Selesai/);
  await waitFor(async () =>
    expect(await withStorage((storage) => storage.count("bills"))).toBe(0),
  );
});

test("ticks off the items of a bill one by one", async () => {
  await inOneStep((step) =>
    step.put("bills", {
      ...bill,
      order: {
        ...bill.order,
        items: [...bill.order.items, { ...tubruk, quantity: 1 }],
      },
    }),
  );
  openApp(`/pesanan/bill/${bill.id}`);
  const latteBox = await box(/^Latte, Panas/);
  const tubrukBox = await box(/^Tubruk/);
  // Two quick taps, before the first is saved.
  act(() => {
    latteBox.click();
    tubrukBox.click();
  });
  const made = async () =>
    (await withStorage((storage) => storage.get("bills", bill.id)))?.progress
      ?.made;
  await waitFor(async () =>
    expect(await made()).toEqual([
      { code: "M-0011", quantity: 2 },
      { code: "M-0021", quantity: 1 },
    ]),
  );
  await check(/^Tubruk.*Selesai$/);
  await box(/^Tubruk.*Belum jadi$/);

  // Taken off and ordered again, so it has to be made again.
  await tap("Kurangi Latte, Panas");
  await tap("Hapus Latte, Panas");
  await tap(/^Latte, Panas/);
  await box(/^Latte, Panas.*Belum jadi$/);
  await waitFor(async () => expect(await made()).toEqual([]));
});
