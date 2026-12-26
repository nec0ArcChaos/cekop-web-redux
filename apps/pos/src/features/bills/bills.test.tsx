import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { dayOf } from "../../lib/day.ts";
import { breakDatabase } from "../../test/memory-database.ts";
import {
  dika,
  menuItems,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import { listOrders } from "../history/orders.ts";
import { inOneStep, readState, withStorage } from "../storage/storage.ts";
import type { Bill } from "./bill.ts";

const now = new Date();
const rina: Bill = {
  id: "0193e1a0-0000-7000-8000-000000000301",
  number: 1,
  day: dayOf(now),
  openedBy: { id: dika.id, name: "Dika" },
  openedAt: now,
  order: {
    items: [
      { code: "M-0011", name: "Latte, Panas", price: 20_000, quantity: 2 },
    ],
    customerName: "Rina",
    customerPhone: "0812-3456-7890",
    service: "dine_in",
  },
};

const addBill = (bill = rina) => inOneStep((step) => step.put("bills", bill));
const allBills = () => withStorage((storage) => storage.all("bills"));

beforeEach(async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
});

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const follow = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("link", { name }));
/** The link in the menu bar, which can also have a number. */
const openOrders = () => follow(/^Pesanan( \d+ belum jadi)?$/);
const textOf = (element: Element) => element.textContent.replace(/\s/g, " ");

/** What is on the page Pesanan, from top to bottom. */
const rows = () =>
  within(screen.getByRole("main")).getAllByRole("listitem").map(textOf);
const nameIt = (name: string) =>
  userEvent.type(screen.getByLabelText("Nama pelanggan"), name);

async function payCash() {
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
}

async function cancelIt(reason: string) {
  await tap("Batalkan pesanan");
  await userEvent.type(screen.getByLabelText("Alasan"), reason);
  // The one in the window.
  await userEvent.click(
    screen.getAllByRole("button", { name: "Batalkan pesanan" }).at(-1)!,
  );
}

test("opens a bill, adds to it and gets paid later", async () => {
  openApp();
  await tap(/^Latte, Panas/);
  await tap("Open bill");
  // It would be hard to find without a name.
  await screen.findByText("Isi nama terlebih dahulu.");
  expect(await allBills()).toEqual([]);
  await nameIt("Rina");
  await tap("Open bill");
  await screen.findByText(/^Pesanan 1, Rina disimpan sebagai open bill\./);
  expect(screen.getByText("Belum ada menu yang dipilih.")).toBeTruthy();

  // The next order gets the next number.
  await tap(/^Tubruk/);
  expect(screen.queryByText(/sebagai open bill/)).toBeNull();
  await nameIt("Tono");
  await payCash();
  await heading("Pesanan 2");

  await openOrders();
  await heading("Pesanan");
  // Only what is not paid yet has the mark of an open bill.
  expect(rows()).toEqual([
    expect.stringMatching(/^Pesanan 2, Tono Belum jadi ?\d/),
    expect.stringMatching(
      /^Pesanan 1, Rina Open bill Belum jadi.*belum dibayar, oleh Sari.*1 × Latte, Panas.*Rp 20\.000/,
    ),
  ]);
  await follow(/^Pesanan 1, Rina/);
  await heading("Pesanan 1");
  await tap(/^Tubruk/);
  await tap("Tambah Latte, Panas");
  await follow("Kembali");
  await heading("Pesanan");
  await waitFor(() =>
    expect(rows()[1]).toMatch(/2 × Latte, Panas \+ 1 × Tubruk.*Rp 52\.500/),
  );

  await follow(/^Pesanan 1, Rina/);
  await payCash();
  await heading("Pesanan 1");
  expect(await screen.findByRole("region", { name: "Struk" })).toBeTruthy();
  expect(await allBills()).toEqual([]);
  const paid = await listOrders(dayOf(new Date()));
  expect(paid.map(({ number }) => number)).toEqual([1, 2]);
  expect(paid[0]).toMatchObject({
    cashier: { name: "Sari" },
    order: { customerName: "Rina", items: [{ quantity: 2 }, { quantity: 1 }] },
    payment: { method: "cash", received: 52_500 },
  });
  // Not the receipt of the order before, which was still on the till.
  await tap("Pesanan baru");
  await heading("Menu");
  expect(screen.getByText("Belum ada menu yang dipilih.")).toBeTruthy();
});

test("keeps every change, and the order on the till", async () => {
  await addBill();
  openApp();
  await tap(/^Tubruk/);
  await openOrders();
  await follow(/^Pesanan 1, Rina/);
  await userEvent.click(await screen.findByRole("radio", { name: /Bawa/ }));
  await tap("Kurangi Latte, Panas");
  // Nothing has to be pressed to save it.
  await follow("Kasir");
  await screen.findByRole("button", { name: "Hapus Tubruk" });
  expect(await allBills()).toEqual([
    {
      ...rina,
      order: {
        ...rina.order,
        items: [{ ...rina.order.items[0], quantity: 1 }],
        service: "takeaway",
      },
      progress: { made: [] },
    },
  ]);
  expect((await readState("till"))?.order.items).toMatchObject([
    { code: "M-0021", quantity: 1 },
  ]);
});

test("keeps the prices and the discount that the customer was told", async () => {
  await addBill({
    ...rina,
    order: { ...rina.order, discount: { kind: "percent", value: 10 } },
  });
  await seedMenu(menuItems.map((item) => ({ ...item, price: 90_000 })));
  // Sari may not give discounts, but Dika already did.
  openApp(`/pesanan/bill/${rina.id}`);
  await heading("Pesanan 1");
  expect(screen.getByText("Diskon 10%")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /diskon/ })).toBeNull();
  await payCash();
  await screen.findByRole("region", { name: "Struk" });
  const [paid] = await listOrders(dayOf(new Date()));
  expect(paid.payment).toEqual({ method: "cash", received: 36_000 });
});

test("counts a bill for the day that it is paid", async () => {
  const yesterday = new Date(now.getTime() - 86_400_000);
  await addBill({
    ...rina,
    number: 9,
    day: dayOf(yesterday),
    openedAt: yesterday,
  });
  openApp("/pesanan");
  // With the date, because it is not from today.
  await screen.findByText(
    /^\d\d\/\d\d\/\d\d,? \d\d\.\d\d, belum dibayar, oleh Dika$/,
  );
  await follow(/^Pesanan 9, Rina/);
  await payCash();
  await heading("Pesanan 1");
  expect(await listOrders(dayOf(yesterday))).toEqual([]);
  expect(await listOrders(dayOf(new Date()))).toMatchObject([
    { id: rina.id, number: 1 },
  ]);
});

test("cancels a bill with a reason, which the daily receipt shows", async () => {
  await addBill();
  openApp();
  await tap(/^Tubruk/);
  await nameIt("Tono");
  await payCash();
  await heading("Pesanan 2");
  await follow("Harian");
  await follow(/Hari ini$/);
  expect(
    textOf((await screen.findByText(/^Masih ada 1 open bill/))!),
  ).toContain("Rp 40.000");

  await openOrders();
  await follow(/^Pesanan 1, Rina/);
  await cancelIt("Pelanggan pulang");
  await follow(/^Pesanan 1, Rina Dibatalkan.*tidak dibayar/);
  await heading("Pesanan 1, Rina");
  await screen.findByText("Pelanggan pulang");
  expect(screen.getByText(/^Oleh Sari/)).toBeTruthy();
  expect(await listOrders(dayOf(new Date()))).toHaveLength(1);

  await follow("Harian");
  await follow(/Hari ini$/);
  const receipt = await screen.findByRole("region", { name: "Struk harian" });
  expect(textOf(receipt)).toMatch(
    /Total ?Rp 12\.500.*Open bill dibatalkan ?Pesanan 1, Rina.*Pelanggan pulang, oleh Sari/,
  );
  expect(screen.queryByText(/^Masih ada/)).toBeNull();
});

test("says so when there is no such bill any more", async () => {
  openApp(`/pesanan/bill/${rina.id}`);
  await screen.findByText("Open bill ini sudah dibayar atau dibatalkan.");
});

test("keeps the name of a bill until there is another one", async () => {
  await addBill();
  openApp(`/pesanan/bill/${rina.id}`);
  await heading("Pesanan 1");
  await userEvent.clear(screen.getByLabelText("Nama pelanggan"));
  await tap("Tambah Latte, Panas");
  await tap("Bayar");
  await screen.findByText("Isi nama terlebih dahulu.");
  await waitFor(async () =>
    expect((await allBills())[0].order).toMatchObject({
      customerName: "Rina",
      items: [{ quantity: 3 }],
    }),
  );
  await nameIt("Tono");
  await follow("Kembali");
  await screen.findByRole("link", { name: /^Pesanan 1, Tono Open bill/ });
});

test("says so if a change cannot be saved", async () => {
  await addBill();
  openApp(`/pesanan/bill/${rina.id}`);
  await heading("Pesanan 1");
  breakDatabase();
  await tap(/^Tubruk/);
  await screen.findByText(/Penyimpanan di perangkat ini tidak bisa dipakai/);
  vi.restoreAllMocks();
  // The next change saves everything.
  await tap("Tambah Tubruk");
  await waitFor(async () =>
    expect((await allBills())[0].order.items[1]).toMatchObject({ quantity: 2 }),
  );
  expect(screen.queryByRole("alert")).toBeNull();
  expect(
    within(screen.getByRole("list", { name: "Isi pesanan" })).getAllByRole(
      "listitem",
    ),
  ).toHaveLength(2);
});
