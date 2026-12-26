import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { dayOf } from "../../lib/day.ts";
import {
  dika,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import type { PaidOrder } from "../payment/payment.ts";
import { inOneStep } from "../storage/storage.ts";
import { listOrders } from "./orders.ts";

const now = new Date();
const rina: PaidOrder = {
  id: "0193e1a0-0000-7000-8000-000000000006",
  number: 1,
  day: dayOf(now),
  cashier: { id: dika.id, name: "Dika" },
  madeAt: now,
  order: {
    items: [
      { code: "M-0011", name: "Latte, Panas", quantity: 2, price: 20_000 },
    ],
    customerName: "Rina",
    service: "takeaway",
    discount: { kind: "percent", value: 10 },
  },
  payment: { method: "cash", received: 50_000 },
};

const yesterday = new Date(now.getTime() - 86_400_000);
const earlier: PaidOrder = {
  ...rina,
  id: "0193e1a0-0000-7000-8000-000000000005",
  day: dayOf(yesterday),
  madeAt: yesterday,
  order: { ...rina.order, customerName: "Bayu" },
};

beforeEach(async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
  await inOneStep(async (step) => {
    for (const order of [rina, earlier]) await step.put("orders", order);
  });
});

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const follow = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("link", { name }));
const textOf = (element: Element) => element.textContent.replace(/\s/g, " ");
/** What is on the page Pesanan, from top to bottom. */
const rows = () =>
  within(screen.getByRole("main")).getAllByRole("listitem").map(textOf);

async function cancelIt(reason: string) {
  await tap("Batalkan pesanan");
  await userEvent.type(screen.getByLabelText("Alasan"), reason);
  // The one in the window.
  const buttons = screen.getAllByRole("button", { name: "Batalkan pesanan" });
  await userEvent.click(buttons.at(-1)!);
}

test("shows today's orders with their receipts, and cancels one", async () => {
  openApp("/pesanan");
  await heading("Pesanan");
  await screen.findByRole("link", { name: /^Pesanan 1/ });
  // It is from before there was a checker.
  expect(rows()).toEqual([expect.stringMatching(/^Pesanan 1, Rina Selesai/)]);
  await follow(/^Pesanan 1, Rina/);
  await heading("Pesanan 1");
  const receipt = textOf(screen.getByRole("region", { name: "Struk" }));
  for (const text of ["2 × Rp 20.000", "Diskon 10%", "Rp 36.000", "Rp 14.000"])
    expect(receipt).toContain(text);
  await heading("Kirim struk");

  await tap("Batalkan pesanan");
  expect(screen.getByText(/^Kembalikan uang sebesar/)).toBeTruthy();
  await tap("Tutup");
  await cancelIt("Salah pesan");
  await screen.findByText("Dibatalkan");
  expect(screen.getByText(/^Oleh Sari/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Batalkan pesanan" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Kirim struk" })).toBeNull();
  const [saved] = await listOrders(dayOf(now));
  expect(saved.cancellation).toEqual({
    by: { id: sari.id, name: "Sari" },
    at: expect.any(Date),
    reason: "Salah pesan",
  });

  await follow("Kembali");
  await heading("Pesanan");
  // Neither ready nor waiting any more.
  expect(rows()).toEqual([
    expect.stringMatching(/^Pesanan 1, Rina Dibatalkan ?\d/),
  ]);
});

test("puts the latest order on top", async () => {
  openApp();
  await tap(/^Tubruk/);
  await userEvent.type(screen.getByLabelText("Nama pelanggan"), "Bayu");
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await heading("Pesanan 2");
  await follow(/^Pesanan 1 belum jadi$/);
  await heading("Pesanan");
  expect(rows()).toEqual([
    expect.stringMatching(
      /^Pesanan 2, Bayu Belum jadi.*Tunai, oleh Sari.*1 × Tubruk/,
    ),
    expect.stringMatching(/^Pesanan 1, Rina Selesai/),
  ]);
});

test("does not cancel an order of the day before", async () => {
  openApp(`/pesanan/${rina.id}`);
  await heading("Pesanan 1");
  await tap("Batalkan pesanan");
  await userEvent.type(screen.getByLabelText("Alasan"), "Salah");
  vi.useFakeTimers({
    toFake: ["Date"],
    now: Date.now() + 86_400_000,
    shouldAdvanceTime: true,
  });
  const buttons = screen.getAllByRole("button", { name: "Batalkan pesanan" });
  await userEvent.click(buttons.at(-1)!);
  await screen.findByText(/sudah tidak bisa dibatalkan/);
  vi.useRealTimers();
  const [saved] = await listOrders(dayOf(now));
  expect(saved.cancellation).toBeUndefined();
});

test("says so if the order is not from today", async () => {
  openApp(`/pesanan/${earlier.id}`);
  await screen.findByText(
    "Pesanan ini tidak ditemukan di daftar pesanan hari ini.",
  );
});

test("marks what has run out, until there is more", async () => {
  openApp();
  await tap("Tandai habis");
  const box = () => screen.getByRole("checkbox", { name: /^Tubruk/ });
  await userEvent.click(box());
  await screen.findByRole("checkbox", { name: /^Tubruk ?Habis$/ });
  await tap("Tutup");
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: /^Tubruk Habis/ }),
    ).toHaveProperty("disabled", true),
  );

  await tap("Tandai habis");
  await userEvent.click(box());
  await screen.findByRole("checkbox", { name: /^Tubruk$/ });
  await tap("Tutup");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /^Tubruk Rp/ })).toHaveProperty(
      "disabled",
      false,
    ),
  );
});

test("keeps the order while someone looks at the others", async () => {
  openApp();
  await tap(/^Tubruk/);
  await userEvent.type(screen.getByLabelText("Nama pelanggan"), "Rina");
  await follow("Pesanan");
  await heading("Pesanan");
  await follow("Kasir");
  expect(await screen.findByLabelText("Nama pelanggan")).toHaveProperty(
    "value",
    "Rina",
  );
});
