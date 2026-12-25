import type { DaySales, StockUsage, User } from "@cerita-kopi/api";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { heading, openPage, sari } from "../../test/app.tsx";
import { answer, requestCount, sentTo } from "@cerita-kopi/ui/test/server.ts";

/** Looks after the stock, and imports what was sold. */
const tari: User = {
  ...sari,
  id: 7,
  name: "Tari",
  username: "tari",
  permissions: ["stock", "sales"],
};

/** Only imports what was sold. */
const lina: User = { ...tari, id: 9, name: "Lina", permissions: ["sales"] };

const december: StockUsage = {
  from: "2026-12-01",
  to: "2026-12-14",
  cost: 27_500,
  cafe: 25_000,
  reservations: 2_500,
  ingredients: [
    {
      ingredientId: 1,
      name: "Biji kopi",
      unit: "g",
      quantity: 75,
      cost: 15_000,
    },
    { ingredientId: 2, name: "Susu", unit: "ml", quantity: 500, cost: 10_000 },
    { ingredientId: 3, name: "Cup", unit: "pcs", quantity: 5, cost: 2_500 },
    {
      ingredientId: 4,
      name: "Es",
      unit: "g",
      quantity: 300,
      cost: 0,
      unpriced: true,
    },
  ],
  withoutRecipe: [
    {
      source: "cafe",
      variantId: 21,
      code: "M-0021",
      name: "Kopi tubruk",
      quantity: 4,
      hasRecipe: true,
    },
    {
      source: "reservations",
      variantId: 22,
      code: "M-0022",
      name: "Latte, Dingin",
      quantity: 1,
      hasRecipe: false,
    },
    {
      source: "cafe",
      code: "X-1",
      name: "Kue lama",
      quantity: 2,
      hasRecipe: false,
    },
  ],
};

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/stock/usage?from=2026-12-01&to=2026-12-14", {
    body: december,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

/** The titles and rows on the page, from top to bottom. */
async function listed(first: string) {
  await heading(first);
  const found = screen.getByRole("main").querySelectorAll("h2, li");
  return [...found].map(({ textContent }) =>
    textContent.replace(/\s+/g, " ").trim(),
  );
}

test("shows what a month used, the most costly first", async () => {
  openPage("/stok/pemakaian", tari);
  expect(await listed("Per bahan")).toEqual([
    "Per bahan",
    "Biji kopi75 gram · 55%Rp 15.000",
    "Susu500 ml · 36%Rp 10.000",
    "Cup5 pcs · 9%Rp 2.500",
    "Es300 gram · 0%Belum ada hargaRp 0",
    "Terjual tanpa resep",
    "Kopi tubrukKafeResepnya sudah ada. Hitung ulang supaya ikut terhitung.4 terjual",
    "Latte, DinginReservasiBelum ada resep1 terjual",
    "Hitung ulang",
  ]);
  expect(screen.getByText("Rp 27.500")).toBeTruthy();
  expect(screen.getByText("Kafe Rp 25.000 · Reservasi Rp 2.500")).toBeTruthy();
  expect(
    screen.getByText(
      "Tidak ada di menu, jadi tidak punya resep: Kue lama (2).",
    ),
  ).toBeTruthy();

  answer("POST /api/stock/usage/recount", {
    body: { sales: 14, reservations: 3 },
  });
  await userEvent.click(screen.getByRole("button", { name: "Hitung ulang" }));
  await screen.findByText(
    "Sudah dihitung ulang: 14 file penjualan dan 3 reservasi.",
  );
  expect(sentTo("POST /api/stock/usage/recount")).toEqual({
    from: "2026-12-01",
    to: "2026-12-14",
  });
});

test("shows one day at a time", async () => {
  answer("GET /api/stock/usage?from=2026-12-13&to=2026-12-13", {
    body: {
      ...december,
      from: "2026-12-13",
      to: "2026-12-13",
      cost: 0,
      cafe: 0,
      reservations: 0,
      ingredients: [],
      withoutRecipe: [],
    },
  });
  openPage("/stok/pemakaian?lihat=hari&periode=2026-12-13", tari);
  await screen.findByText("Belum ada menu terjual yang tercatat di sini.");
  expect(screen.getByText("Minggu, 13 Desember 2026")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Hitung ulang" })).toBeNull();
  expect(
    screen.getByRole("link", { name: "Hari berikutnya" }).getAttribute("href"),
  ).toBe("/stok/pemakaian?lihat=hari&periode=2026-12-14");
});

const day: DaySales = {
  date: "2026-12-14",
  version: 1,
  cancelled: [],
  sale: {
    id: 70,
    items: [
      {
        code: "M-0021",
        name: "Kopi tubruk",
        variantId: 21,
        quantity: 4,
        price: 12_000,
      },
    ],
    orders: 4,
    quantity: 4,
    total: 48_000,
    discount: 0,
    cash: 48_000,
    qris: 0,
    cancelledOrders: 0,
    cancelledTotal: 0,
    savedBy: "Lina",
    savedAt: "2026-12-14T15:05:09.123Z",
  },
};

test("shows what the café used on the page of a day", async () => {
  answer("GET /api/sales/2026-12-14", { body: day });
  answer("GET /api/stock/usage?from=2026-12-14&to=2026-12-14&source=cafe", {
    body: {
      ...december,
      from: "2026-12-14",
      to: "2026-12-14",
      ingredients: december.ingredients.slice(0, 2),
      cost: 25_000,
      withoutRecipe: december.withoutRecipe.slice(0, 1),
    },
  });
  openPage("/penjualan/2026-12-14", tari);
  await heading("Bahan terpakai");
  await screen.findByText("Senilai Rp 25.000.");
  expect(
    screen.getByRole("link", { name: /^Biji kopi/ }).getAttribute("href"),
  ).toBe("/stok/bahan/1?bulan=2026-12");
  expect(
    screen.getByRole("link", { name: "Lihat yang mana" }).getAttribute("href"),
  ).toBe("/stok/pemakaian?lihat=hari&periode=2026-12-14");
});

test("leaves the stock out for whoever does not look after it", async () => {
  answer("GET /api/sales/2026-12-14", { body: day });
  openPage("/penjualan/2026-12-14", lina);
  await heading("Terjual");
  expect(screen.queryByRole("heading", { name: "Bahan terpakai" })).toBeNull();
  expect(requestCount("GET /api/stock/usage")).toBe(0);
});
