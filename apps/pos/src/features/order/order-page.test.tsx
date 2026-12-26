import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { dayOf } from "../../lib/day.ts";
import { breakDatabase } from "../../test/memory-database.ts";
import {
  dika,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import { listOrders } from "../history/orders.ts";

beforeEach(async () => {
  await seedMenu(undefined, ["M-0041"]);
});

async function openPage(account = dika) {
  await seedAccounts([dika, sari, account], account);
  openApp();
  await screen.findByRole("heading", { name: "Menu" });
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const type = (label: string, text: string) =>
  userEvent.type(screen.getByLabelText(label), text);
const choose = (name: string) =>
  userEvent.click(screen.getByRole("radio", { name }));
const saved = async () => (await listOrders(dayOf(new Date())))[0];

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

  await tap(/^Rp\s100.000$/);
  expect(screen.queryByText("Kurang Rp 2.500.")).toBeNull();
  expect(screen.getByText("Rp 47.500")).toBeTruthy();
  await tap("Selesai");

  await screen.findByRole("heading", { name: "Pesanan 1" });
  const receipt = screen.getByRole("region", { name: "Struk" });
  expect(screen.getByText("Kembalian", { selector: "p" })).toBeTruthy();
  for (const text of ["Rina", "Dika", "2 × Rp 20.000", "Rp 47.500"])
    expect(within(receipt).getByText(text)).toBeTruthy();
  expect(await saved()).toEqual({
    id: expect.any(String),
    number: 1,
    day: dayOf(new Date()),
    cashier: { id: dika.id, name: "Dika" },
    madeAt: expect.any(Date),
    order: {
      items: [
        { code: "M-0011", name: "Latte, Panas", price: 20_000, quantity: 2 },
        { code: "M-0021", name: "Tubruk", price: 12_500, quantity: 1 },
      ],
      customerName: "Rina",
      service: "takeaway",
    },
    payment: { method: "cash", received: 100_000 },
    progress: { made: [] },
  });

  await tap("Pesanan baru");
  await screen.findByText("Belum ada menu yang dipilih.");
});

test("keeps the customer's number for the receipt", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await type("Nama pelanggan", "Rina");
  await type("Nomor HP", "0812-345");
  // Only once someone is done typing.
  expect(screen.queryByText("Periksa kembali nomor ini.")).toBeNull();
  await tap(/^Tubruk/);
  expect(screen.getByText("Periksa kembali nomor ini.")).toBeTruthy();
  await type("Nomor HP", "6-7890");
  await userEvent.tab();
  expect(screen.queryByText("Periksa kembali nomor ini.")).toBeNull();

  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await screen.findByRole("heading", { name: "Pesanan 1" });
  expect(await screen.findByLabelText(/^Nomor WhatsApp/)).toHaveProperty(
    "value",
    "0812-3456-7890",
  );
  // It is not on the receipt, which people pass on.
  const receipt = screen.getByRole("region", { name: "Struk" });
  expect(receipt.textContent).not.toContain("0812");
  expect((await saved()).order).toMatchObject({
    customerName: "Rina",
    customerPhone: "0812-3456-7890",
  });

  await tap("Pesanan baru");
  await tap(/^Tubruk/);
  expect(await screen.findByLabelText("Nomor HP")).toHaveProperty("value", "");
});

test("asks for a name before paying, once there is an order", async () => {
  await openPage();
  // Nothing to fill in yet.
  expect(screen.queryByLabelText("Nama pelanggan")).toBeNull();
  expect(screen.queryByLabelText("Nomor HP")).toBeNull();
  await tap(/^Tubruk/);
  await tap("Bayar");
  await screen.findByText("Isi nama terlebih dahulu.");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(screen.getByLabelText("Nama pelanggan"));

  await type("Nama pelanggan", "Rina");
  expect(screen.queryByText("Isi nama terlebih dahulu.")).toBeNull();
  // The number is up to the customer.
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await screen.findByRole("heading", { name: "Pesanan 1" });
  expect((await saved()).order).toMatchObject({ customerName: "Rina" });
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

test("takes a typed quantity", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Jumlah Tubruk: 1");
  const field = () => screen.getByLabelText("Jumlah");
  await userEvent.clear(field());
  await type("Jumlah", "0");
  await tap("Pakai");
  await screen.findByText("Isi angka 1 atau lebih.");

  await userEvent.clear(field());
  await type("Jumlah", "12");
  await userEvent.keyboard("{Enter}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(button("Jumlah Tubruk: 12")).toBeTruthy();
  expect(button(/^Tubruk/).textContent).toContain("12×");
  const items = screen.getByRole("list", { name: "Isi pesanan" });
  expect(within(items).getByText("Rp 150.000")).toBeTruthy();

  await tap("Tambah Tubruk");
  expect(button("Jumlah Tubruk: 13")).toBeTruthy();
});

test("only takes fewer of what has run out", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Tambah Tubruk");
  await tap("Tandai habis");
  await userEvent.click(screen.getByRole("checkbox", { name: /^Tubruk/ }));
  await screen.findByRole("checkbox", { name: /^Tubruk ?Habis$/ });
  await tap("Tutup");

  await waitFor(() =>
    expect(button("Tambah Tubruk")).toHaveProperty("disabled", true),
  );
  await tap("Jumlah Tubruk: 2");
  expect(
    screen.getByText("Sedang habis, jadi hanya bisa dikurangi."),
  ).toBeTruthy();
  await userEvent.clear(screen.getByLabelText("Jumlah"));
  await type("Jumlah", "3");
  await tap("Pakai");
  await screen.findByText("Sedang habis, jadi paling banyak 2.");
  await userEvent.clear(screen.getByLabelText("Jumlah"));
  await type("Jumlah", "1");
  await tap("Pakai");
  expect(button("Jumlah Tubruk: 1")).toBeTruthy();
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
  await type("Nama pelanggan", "Rina");
  await tap("Bayar");
  await choose("QRIS");
  await tap("Uang sudah masuk");
  await screen.findByRole("heading", { name: "Pesanan 1" });
  const { order, payment } = await saved();
  expect(order.discount).toEqual({ kind: "percent", value: 15 });
  expect(payment).toEqual({ method: "qris" });
  await tap("Pesanan baru");
  await tap(/^Tubruk/);
  await type("Nama pelanggan", "Rina");
  await tap("Bayar");
  await tap("Uang pas");
  await tap("Selesai");
  await screen.findByRole("heading", { name: "Pesanan 2" });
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

  await type("Nama pelanggan", "Rina");
  await tap("Bayar");
  await screen.findByText(/Pesanan ini gratis/);
  await tap("Tutup");
  await tap("Ubah diskon");
  await tap("Hapus diskon");
  expect(screen.queryByText("Diskon")).toBeNull();
  expect(button("Beri diskon")).toBeTruthy();
});

test("does not offer a discount to who may not give it", async () => {
  await openPage(sari);
  await tap(/^Tubruk/);
  expect(button("Bayar")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Beri diskon" })).toBeNull();
});

test("says so if the device cannot save the order", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await type("Nama pelanggan", "Rina");
  await tap("Bayar");
  await tap("Uang pas");
  breakDatabase();
  await tap("Selesai");
  await screen.findByText(/Penyimpanan di perangkat ini tidak bisa dipakai/);
  expect(screen.queryByRole("heading", { name: /^Pesanan \d/ })).toBeNull();

  vi.restoreAllMocks();
  expect(await listOrders(dayOf(new Date()))).toEqual([]);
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
  // The name stays in sight without items, so nobody else gets it.
  await tap("Hapus Tubruk");
  expect(screen.getByLabelText("Nama pelanggan")).toHaveProperty(
    "value",
    "Rina",
  );
  await tap("Kosongkan pesanan");
  await tap("Kosongkan");
  await screen.findByText("Belum ada menu yang dipilih.");
  expect(screen.queryByLabelText("Nama pelanggan")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Kosongkan pesanan" }),
  ).toBeNull();
});

test("takes off a discount of whoever was logged in before", async () => {
  await openPage();
  await tap(/^Tubruk/);
  await tap("Beri diskon");
  await type("Berapa persen", "100");
  await tap("Pakai");
  expect(screen.getByText("Diskon 100%")).toBeTruthy();
  cleanup();

  await openPage(sari);
  expect(button(/^Tubruk/).textContent).toContain("1×");
  expect(screen.queryByText("Diskon 100%")).toBeNull();
});

test("gives a discount if the admin allows it", async () => {
  await openPage({ ...sari, mayDiscount: true });
  await tap(/^Tubruk/);
  expect(button("Beri diskon")).toBeTruthy();
});

test("counts the orders of every day from 1", async () => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-20T03:30:00+07:00"),
    shouldAdvanceTime: true,
  });
  await openPage();
  for (const moment of [
    "2026-12-20T03:59:00+07:00",
    "2026-12-20T04:00:00+07:00",
  ]) {
    vi.setSystemTime(new Date(moment));
    await tap(/^Tubruk/);
    await type("Nama pelanggan", "Rina");
    await tap("Bayar");
    await tap("Uang pas");
    await tap("Selesai");
    // The day starts at 04.00.
    await screen.findByRole("heading", { name: "Pesanan 1" });
    await tap("Pesanan baru");
  }
  vi.useRealTimers();
  expect(await listOrders("2026-12-19")).toHaveLength(1);
  expect(await listOrders("2026-12-20")).toHaveLength(1);
});
