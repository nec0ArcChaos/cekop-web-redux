import type { DaySales, DayTotal, Sale, User } from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";

/** Imports what was sold, and can do nothing else. */
const lina: User = {
  ...sari,
  id: 9,
  name: "Lina",
  username: "lina",
  permissions: ["sales"],
};

const item = (code: string, name: string, quantity: number, price: number) => ({
  code,
  name,
  variantId: Number(code.slice(2)),
  quantity,
  price,
});

/**
 * From the POS. The hot one went for less in the morning, and the small one is
 * no longer on the menu.
 */
const sale: Sale = {
  id: 70,
  key: { code: "910C-75D1-2EC7-8E8D", name: "Tablet kasir" },
  items: [
    item("M-0032", "Latte, Dingin", 5, 22_000),
    item("M-0031", "Latte, Panas", 3, 19_000),
    { code: "M-0033", name: "Latte, Kecil", quantity: 1, price: 15_000 },
  ],
  orders: 6,
  quantity: 9,
  total: 177_000,
  discount: 5_000,
  cash: 100_000,
  qris: 77_000,
  cancelledOrders: 1,
  cancelledTotal: 22_000,
  opening: 200_000,
  savedBy: "Lina",
  savedAt: "2026-12-14T15:05:09.123Z",
};

const empty: DaySales = {
  date: "2026-12-14",
  version: 0,
  cancelled: [],
};
const recorded: DaySales = { ...empty, version: 1, sale };

const unrecorded = (date: string): DayTotal => ({
  date,
  recorded: false,
  closed: false,
  manual: false,
  quantity: 0,
  total: 0,
  discount: 0,
  cash: 0,
  qris: 0,
});
const total = (date: string, quantity: number, total: number): DayTotal => ({
  ...unrecorded(date),
  recorded: true,
  quantity,
  total,
});

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/sales?from=2026-12-13&to=2026-12-14", {
    body: [total("2026-12-13", 1024, 18_500_000), unrecorded("2026-12-14")],
  });
  answer("GET /api/sales/2026-12-14", { body: empty });
  // Owners also see which ingredients a day used.
  answer("GET /api/stock/usage", {
    body: {
      from: "2026-12-14",
      to: "2026-12-14",
      cost: 0,
      cafe: 0,
      reservations: 0,
      ingredients: [],
      withoutRecipe: [],
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const button = (name: string) => screen.findByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });

/** The space in a price is one that does not break. */
const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

/** The rows of the lists on the page, from top to bottom. */
async function listed() {
  const page = within(await screen.findByRole("main"));
  return (await page.findAllByRole("listitem")).map(textOf);
}

async function soldItems() {
  const rows = within(await screen.findByRole("table")).getAllByRole("row");
  return rows.map(({ children }) => [...children].map(textOf).join(" | "));
}

/** Names with their values, such as "Tunai: Rp 100.000". */
async function details() {
  const [first] = await screen.findAllByRole("definition");
  const all = first.parentElement?.children ?? [];
  const lines: string[] = [];
  for (let i = 0; i < all.length; i += 2)
    lines.push(`${textOf(all[i])}: ${textOf(all[i + 1])}`);
  return lines;
}

test("shows today and yesterday to whoever imports them", async () => {
  const recent = [
    "Hari iniSen, 14 DesBelum diimpor",
    "KemarinMin, 13 Des1.024 terjualRp 18.500.000",
  ];
  openPage("/", lina);
  await heading("Penjualan");
  expect(await listed()).toEqual(recent);

  await userEvent.click(await link("Penjualan"));
  await screen.findByText(
    "Impor file penjualan dari kasir setelah kafe tutup.",
  );
  expect(await listed()).toEqual(recent);
  expect(screen.queryByRole("navigation", { name: "Bulan" })).toBeNull();
  expect((await link("Impor penjualan")).getAttribute("href")).toBe(
    "/penjualan/impor",
  );
  // Only owners register the keys of the POS.
  expect(screen.queryByRole("link", { name: "Kunci kasir" })).toBeNull();
});

test("shows every day of a month to whoever sees the reports", async () => {
  answer("GET /api/sales?from=2026-12-01&to=2026-12-14", {
    body: [
      { ...total("2026-12-11", 20, 400_000), manual: true },
      { ...unrecorded("2026-12-12"), closed: true },
      { ...total("2026-12-13", 1024, 18_500_000), closed: true },
      unrecorded("2026-12-14"),
    ],
  });
  answer("GET /api/sales?from=2026-11-01&to=2026-11-30", {
    body: [unrecorded("2026-11-29"), total("2026-11-30", 2, 44_000)],
  });
  openPage("/penjualan", dika);
  expect(await listed()).toEqual([
    "Hari iniSen, 14 DesBelum diimpor",
    "KemarinMin, 13 Des1.024 terjualRp 18.500.000",
    "Sab, 12 DesTutup",
    "Jum, 11 Des20 terjual, diisi manualRp 400.000",
  ]);
  expect(screen.getByText("Rp 18.900.000")).toBeTruthy();
  expect(screen.getByText("1.044 terjual")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Bulan berikutnya" })).toBeNull();
  expect((await link("Kunci kasir")).getAttribute("href")).toBe(
    "/penjualan/kunci-kasir",
  );

  await userEvent.click(await link("Bulan sebelumnya"));
  await screen.findByText("November 2026");
  await expect
    .poll(listed)
    .toEqual(["Sen, 30 Nov2 terjualRp 44.000", "Min, 29 NovBelum diimpor"]);

  await userEvent.click(await link("Bulan berikutnya"));
  await screen.findByText("Desember 2026");
});

test("shows what the POS sold on a day", async () => {
  answer("GET /api/sales/2026-12-14", { body: recorded });
  openPage("/penjualan/2026-12-14", lina);
  await screen.findByText("Diimpor oleh Lina, 14 Des jam 22:05");
  expect(await details()).toEqual([
    "Dari: Kasir, Tablet kasir (910C-75D1-2EC7-8E8D)",
    "Pesanan: 6",
    "Tunai: Rp 100.000",
    "QRIS: Rp 77.000",
    "Dibatalkan: 1 pesanan, Rp 22.000",
    "Uang awal: Rp 200.000",
  ]);
  expect(await soldItems()).toEqual([
    "Menu | Terjual | Total",
    "Latte, DinginRp 22.000 | 5 | Rp 110.000",
    "Latte, PanasRp 19.000 | 3 | Rp 57.000",
    "Latte, KecilRp 15.000 | 1 | Rp 15.000",
    "Jumlah | 9 | Rp 182.000",
    "Diskon | −Rp 5.000",
    "Pemasukan | Rp 177.000",
  ]);
  expect(screen.queryByText("Batalkan penjualan")).toBeNull();
  expect((await link("Impor lagi")).getAttribute("href")).toBe(
    "/penjualan/impor",
  );
});

test("marks what was filled in by hand", async () => {
  const manual = {
    ...sale,
    key: undefined,
    orders: 0,
    cash: 0,
    qris: 0,
    cancelledOrders: 0,
    cancelledTotal: 0,
    opening: undefined,
  };
  answer("GET /api/sales/2026-12-14", { body: { ...recorded, sale: manual } });
  openPage("/penjualan/2026-12-14", lina);
  expect(await details()).toEqual(["Dari: Diisi manual"]);
});

test("cancels a file of another day", async () => {
  answer("GET /api/sales/2026-12-14", { body: recorded });
  openPage("/penjualan/2026-12-14", dika);
  await heading("Salah file?");
  await userEvent.click(await button("Batalkan penjualan"));
  await screen.findByText("Wajib diisi.");

  const cancellation = {
    by: "Dika",
    at: "2026-12-14T23:30:00Z",
    reason: "File tanggal 13",
  };
  answer("PUT /api/sales/2026-12-14/cancellation", { status: 204 });
  answer("GET /api/sales/2026-12-14", {
    body: { ...empty, version: 2, cancelled: [{ ...sale, cancellation }] },
  });
  await userEvent.type(
    await screen.findByRole("textbox", { name: "Alasan" }),
    "File tanggal 13{Enter}",
  );
  await screen.findByText("Penjualannya sudah dibatalkan.");
  expect(sentTo("PUT /api/sales/2026-12-14/cancellation")).toEqual({
    version: 1,
    reason: "File tanggal 13",
  });

  await heading("Belum diimpor");
  await heading("Dibatalkan");
  expect((await listed())[0]).toMatch(
    /^File tanggal 13Diimpor oleh Lina, 14 Des jam 22:05Dibatalkan oleh Dika, 15 Des jam 06:30Dari/,
  );
  expect((await soldItems()).at(-1)).toBe("Pemasukan | Rp 177.000");
  expect(
    screen.queryByRole("button", { name: "Batalkan penjualan" }),
  ).toBeNull();
  expect((await link("Impor penjualan")).getAttribute("href")).toBe(
    "/penjualan/impor",
  );
});

test("says so if nothing was sold", async () => {
  const nothing = { ...sale, items: [], quantity: 0, total: 0, discount: 0 };
  answer("GET /api/sales/2026-12-14", { body: { ...recorded, sale: nothing } });
  openPage("/penjualan/2026-12-14", lina);
  await screen.findByText("Tidak ada yang terjual.");
});

test("shows by itself what someone else imports", async () => {
  vi.useRealTimers();
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    now: new Date("2026-12-14T15:00:00Z"),
  });
  openPage("/penjualan/2026-12-14", lina);
  await heading("Belum diimpor");

  answer("GET /api/sales/2026-12-14", { body: recorded });
  await vi.advanceTimersByTimeAsync(30_000);
  await heading("Terjual");
});

test("explains why a day cannot be opened", async () => {
  const message = "Kamu cuma bisa membuka penjualan hari ini dan kemarin.";
  refuse("GET /api/sales/2026-12-01", 403, message);
  openPage("/penjualan/2026-12-01", lina);
  await heading("Penjualan tidak bisa dibuka");
  expect(screen.getByText(message)).toBeTruthy();
});

test("says so if the address has no date", async () => {
  refuse("GET /api/sales/besok", 422, "Ada isian yang belum benar.");
  openPage("/penjualan/besok", lina);
  await screen.findByText("Alamatnya mungkin salah ketik.");
});

test.each(["/penjualan", "/penjualan/2026-12-14", "/penjualan/impor"])(
  "keeps %s closed for others",
  async (path) => {
    openPage(path, sari);
    await heading("Kamu belum punya akses ke halaman ini");
  },
);

test("keeps the cashier keys for owners", async () => {
  openPage("/penjualan/kunci-kasir", lina);
  await heading("Kamu belum punya akses ke halaman ini");
});
