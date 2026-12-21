import type { Category, OrderInput, User } from "@cerita-kopi/api";
import { UserContext } from "@cerita-kopi/ui/auth/session.ts";
import { createQueryClient } from "@cerita-kopi/ui/query-client.ts";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { dayOf } from "../outbox/today.ts";
import { Outbox } from "../outbox/outbox.tsx";
import { OrderPage } from "./order-page.tsx";

const dika: User = {
  id: 1,
  name: "Dika",
  username: "dika",
  role: "Pemilik",
  passwordTemporary: false,
  owner: true,
  permissions: ["orders", "discounts"],
};

const variant = (id: number, name: string, price: number, soldOut = false) => ({
  id,
  code: `M-${String(id).padStart(4, "0")}`,
  name,
  price,
  soldOut,
});

const menu: Category[] = [
  {
    id: 1,
    name: "Kopi",
    products: [
      {
        id: 1,
        name: "Latte",
        active: true,
        version: 1,
        variants: [variant(11, "Panas", 20_000), variant(12, "Dingin", 22_000)],
      },
      {
        id: 2,
        name: "Tubruk",
        active: true,
        version: 1,
        variants: [variant(21, "", 12_500)],
      },
      {
        id: 3,
        name: "Kopi lama",
        active: false,
        version: 1,
        variants: [variant(31, "", 9_000)],
      },
    ],
  },
  {
    id: 2,
    name: "Makanan",
    products: [
      {
        id: 4,
        name: "Roti bakar",
        active: true,
        version: 1,
        variants: [variant(41, "", 15_000, true)],
      },
      {
        id: 5,
        name: "Pisang goreng",
        active: true,
        version: 1,
        variants: [variant(51, "", 0)],
      },
    ],
  },
];

const id = "0193e1a0-0000-7000-8000-000000000001";
const route = `PUT /api/orders/${id}`;

beforeEach(() => {
  vi.spyOn(crypto, "randomUUID").mockReturnValue(id);
  answer("GET /api/menu", { body: menu });
  answer("GET /api/orders", { body: [] });
  answer("GET /api/orders/today", {
    body: { now: new Date(), day: dayOf(new Date()), lastNumber: 6 },
  });
  answer(route, { status: 204 });
});

const askedToday = () => requestCount("GET /api/orders/today");

async function openPage(user = dika) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UserContext value={user}>
        <Outbox />
        <OrderPage />
      </UserContext>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Menu" });
  await waitFor(() => expect(askedToday()).toBeGreaterThan(0));
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const type = (label: string, text: string) =>
  userEvent.type(screen.getByLabelText(label), text);
const choose = (name: string) =>
  userEvent.click(screen.getByRole("radio", { name }));
const sent = () => sentTo(route) as OrderInput;

test("takes an order and gives change", async () => {
  await openPage();
  await tap(/^Latte, Panas/);
  await tap(/^Latte, Panas/);
  await tap(/^Tubruk/);
  await type("Nama pelanggan", "Rina");
  await choose("Bawa pulang");
  await tap("Bayar");

  await type("Uang yang diterima", "50.000");
  await tap("Selesai");
  await screen.findByText("Kurang Rp 2.500.");
  expect(requestCount(route)).toBe(0);

  await tap(/^Rp\s100.000$/);
  expect(screen.queryByText("Kurang Rp 2.500.")).toBeNull();
  expect(screen.getByText("Rp 47.500")).toBeTruthy();
  await tap("Selesai");

  await screen.findByRole("heading", { name: "Pesanan 7" });
  const receipt = screen.getByRole("region", { name: "Struk" });
  expect(screen.getByText("Kembalian", { selector: "p" })).toBeTruthy();
  for (const text of ["Rina", "Dika", "2 × Rp 20.000", "Rp 47.500"])
    expect(within(receipt).getByText(text)).toBeTruthy();
  await waitFor(() => expect(requestCount(route)).toBe(1));
  expect(sent()).toEqual({
    number: 7,
    madeBy: 1,
    madeAt: expect.stringMatching(/Z$/),
    customerName: "Rina",
    service: "takeaway",
    items: [
      { variantId: 11, quantity: 2, price: 20_000 },
      { variantId: 21, quantity: 1, price: 12_500 },
    ],
    discount: 0,
    total: 52_500,
    payment: "cash",
    cashReceived: 100_000,
  });

  await tap("Pesanan baru");
  await screen.findByText("Ketuk menu untuk menambahkannya.");
});

test("counts taps that come before the screen has changed", async () => {
  await openPage();
  act(() => {
    button(/^Tubruk/).click();
    button(/^Tubruk/).click();
  });
  expect(button(/^Tubruk/).textContent).toContain("2×");
  act(() => {
    button("Tambah Tubruk").click();
    button("Tambah Tubruk").click();
  });
  expect(button(/^Tubruk/).textContent).toContain("4×");
});

test("shows the menu by category, and what has run out", async () => {
  await openPage();
  expect(button(/^Roti bakar Habis/)).toHaveProperty("disabled", true);
  expect(button(/^Pisang goreng Belum ada harga/)).toHaveProperty(
    "disabled",
    true,
  );
  expect(screen.queryByText("Kopi lama")).toBeNull();

  await tap("Makanan");
  expect(screen.queryByText("Tubruk")).toBeNull();
  await type("Cari menu", "dingin");
  expect(button(/^Latte, Dingin/)).toBeTruthy();
  expect(screen.queryByText("Latte, Panas")).toBeNull();
  await type("Cari menu", "zzz");
  expect(screen.getByText(/Tidak ada menu yang cocok/)).toBeTruthy();
});

test("gives a discount", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Beri diskon");
  await type("Berapa persen", "150");
  await tap("Pakai");
  await screen.findByText("Isi antara 1 dan 100.");
  await userEvent.clear(screen.getByLabelText("Berapa persen"));
  await type("Berapa persen", "15");
  await userEvent.keyboard("{Enter}");

  expect(screen.getByText("Diskon 15%")).toBeTruthy();
  expect(screen.getAllByText("Rp 10.600")).toBeTruthy();
  await tap("Bayar");
  await choose("QRIS");
  await tap("Uang sudah masuk");
  await screen.findByRole("heading", { name: "Pesanan 7" });
  await waitFor(() => expect(requestCount(route)).toBe(1));
  const { discount, discountPercent, total, payment, cashReceived } = sent();
  expect({ discount, discountPercent, total, payment, cashReceived }).toEqual({
    discount: 1_900,
    discountPercent: 15,
    total: 10_600,
    payment: "qris",
    cashReceived: undefined,
  });
});

test("can be free, and takes a discount off again", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Beri diskon");
  await choose("Rupiah");
  await type("Berapa rupiah", "20.000");
  await tap("Pakai");
  await screen.findByText("Paling banyak Rp 12.500.");
  await userEvent.clear(screen.getByLabelText("Berapa rupiah"));
  await type("Berapa rupiah", "12.500");
  await tap("Pakai");

  await tap("Bayar");
  await screen.findByText(/Pesanan ini gratis/);
  await tap("Tutup");
  await tap("Ubah diskon");
  await tap("Hapus diskon");
  expect(screen.queryByText("Diskon")).toBeNull();
  expect(button("Beri diskon")).toBeTruthy();
});

test("does not offer a discount to who may not give it", async () => {
  await openPage({ ...dika, permissions: ["orders"] });
  await tap(/^Tubruk/);
  expect(button("Bayar")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Beri diskon" })).toBeNull();
});

test("sells on if the order cannot be sent", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Bayar");
  await tap("Uang pas");
  refuse(route, 500, "Ada yang salah di server.");
  await tap("Selesai");
  await screen.findByRole("heading", { name: "Pesanan 7" });
  await tap("Pesanan baru");
  expect(
    await screen.findByText("Ketuk menu untuk menambahkannya."),
  ).toBeTruthy();
});

test("says so if the device cannot save the order", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Bayar");
  await tap("Uang pas");
  vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementation(() => {
    throw new DOMException("", "QuotaExceededError");
  });
  await tap("Selesai");
  await screen.findByText(/Penyimpanan di perangkat ini tidak bisa dipakai/);
  expect(screen.queryByRole("heading", { name: /^Pesanan \d/ })).toBeNull();

  vi.restoreAllMocks();
  await tap("Tambah Tubruk");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(button("Bayar")).toBeTruthy();
});

test("starts over when the customer changes their mind", async () => {
  await openPage();
  expect(
    screen.queryByRole("button", { name: "Kosongkan pesanan" }),
  ).toBeNull();
  await tap(/^Tubruk/);
  await type("Nama pelanggan", "Rina");
  await tap("Kosongkan pesanan");
  await tap("Kosongkan");
  await screen.findByText("Ketuk menu untuk menambahkannya.");
  await tap(/^Tubruk/);
  expect(screen.getByLabelText("Nama pelanggan")).toHaveProperty("value", "");
});

test("takes off a discount of whoever was logged in before", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Beri diskon");
  await type("Berapa persen", "100");
  await tap("Pakai");
  expect(screen.getByText("Diskon 100%")).toBeTruthy();
  cleanup();

  await openPage({ ...dika, id: 2, permissions: ["orders"] });
  expect(button(/^Tubruk/).textContent).toContain("1×");
  expect(screen.queryByText("Diskon 100%")).toBeNull();
});
