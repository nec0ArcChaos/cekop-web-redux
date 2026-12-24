import type {
  Ingredient,
  IngredientHistory,
  StockPurchase,
} from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { heading, openPage, sari } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

const coffee: Ingredient = {
  id: 1,
  version: 1,
  name: "Biji kopi",
  unit: "g",
  minimum: 500,
  active: true,
  usedIn: [],
};
const milk: Ingredient = {
  id: 2,
  version: 1,
  name: "Susu",
  unit: "ml",
  packSize: 1000,
  minimum: 0,
  active: true,
  usedIn: [],
};
const sugar: Ingredient = {
  id: 3,
  version: 1,
  name: "Gula aren",
  unit: "g",
  minimum: 0,
  active: false,
  usedIn: [],
};

const milkBought: StockPurchase = {
  id: 21,
  version: 1,
  date: "2026-12-03",
  ingredientId: 2,
  ingredient: "Susu",
  unit: "ml",
  quantity: 3000,
  price: 54_000,
  opening: false,
  shop: "Pasar Kosambi",
  note: "",
  addedBy: "Tari",
  addedAt: "2026-12-03T05:00:00Z",
};
const coffeeBought: StockPurchase = {
  ...milkBought,
  id: 22,
  date: "2026-12-05",
  ingredientId: 1,
  ingredient: "Biji kopi",
  unit: "g",
  quantity: 1000,
  price: 250_000,
  shop: "",
};
const moreMilk: StockPurchase = {
  ...milkBought,
  id: 23,
  date: "2026-12-10",
  quantity: 2000,
  price: 36_000,
};
const openingCoffee: StockPurchase = {
  ...coffeeBought,
  id: 20,
  date: "2026-12-01",
  quantity: 500,
  price: 100_000,
  opening: true,
};
const wrong: StockPurchase = {
  ...milkBought,
  id: 24,
  version: 2,
  price: 540_000,
  cancelled: {
    by: "Dika",
    at: "2026-12-04T02:00:00Z",
    reason: "Kelebihan nol",
  },
};

/** Looks after the stock, and nothing else. */
const tari = {
  ...sari,
  id: 7,
  name: "Tari",
  username: "tari",
  permissions: ["stock" as const],
};

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/ingredients", { body: [coffee, sugar, milk] });
  answer("GET /api/stock/purchases?from=2026-12-01&to=2026-12-14", {
    body: [moreMilk, wrong, coffeeBought, milkBought, openingCoffee],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const button = (name: string) => screen.findByRole("button", { name });
const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });

/** The rows of the list under a title. */
function rowsOf(title: string) {
  const section = screen
    .getByRole("heading", { name: title })
    .closest("section");
  return [...(section?.querySelectorAll("li") ?? [])].map(({ textContent }) =>
    textContent.replace(/\s+/g, " ").trim(),
  );
}

test("lists the purchases of a month, the largest spending first", async () => {
  openPage("/stok/belanja", tari);
  await heading("Per bahan");
  // The stock that was there already is not money that went out.
  expect(screen.getByText("Rp 340.000")).toBeTruthy();
  expect(
    screen.getByText("3 kali dibeli · stok awal senilai Rp 100.000"),
  ).toBeTruthy();
  expect(rowsOf("Per bahan")).toEqual([
    "Biji kopi1.000 gram · 74%Rp 250.000",
    "Susu5.000 ml · 26%Rp 90.000",
  ]);
  expect(rowsOf("Semua belanja")).toHaveLength(4);
  expect(rowsOf("Semua belanja")[3]).toContain("500 gram · Stok awal");
  expect(rowsOf("Dibatalkan")).toEqual([
    expect.stringContaining("Dibatalkan: Kelebihan nol"),
  ]);
});

test("records a receipt, with packs to count the amount", async () => {
  openPage("/stok/belanja/baru", tari);
  await heading("Nota");
  const first = within(screen.getByRole("group", { name: "Baris 1" }));
  // What is not used any more is not bought either.
  expect(first.queryByRole("option", { name: "Gula aren" })).toBeNull();
  await userEvent.selectOptions(first.getByLabelText("Bahan"), "Susu");
  await userEvent.type(
    first.getByRole("textbox", { name: "Kemasan (isi 1.000 ml)" }),
    "3",
  );
  expect(
    first.getByRole<HTMLInputElement>("textbox", { name: "Jumlah (ml)" }).value,
  ).toBe("3.000");
  await userEvent.type(
    first.getByRole("textbox", { name: "Harga total" }),
    "54.000",
  );

  await userEvent.click(await button("Tambah baris"));
  const second = within(screen.getByRole("group", { name: "Baris 2" }));
  await userEvent.selectOptions(second.getByLabelText("Bahan"), "Biji kopi");
  expect(second.queryByRole("textbox", { name: /Kemasan/ })).toBeNull();
  await userEvent.type(
    second.getByRole("textbox", { name: "Jumlah (gram)" }),
    "1.000",
  );
  const price = second.getByRole("textbox", { name: "Harga total" });
  await userEvent.type(price, "dua ratus ribu");
  await userEvent.type(field("Toko"), "Pasar Kosambi");
  await userEvent.click(await button("Simpan"));
  await second.findByText("Tulis harganya, misalnya 25.000.");
  expect(requestCount("POST /api/stock/purchases")).toBe(0);

  answer("POST /api/stock/purchases", {
    status: 201,
    body: [
      { ...milkBought, date: "2026-12-14" },
      { ...coffeeBought, date: "2026-12-14" },
    ],
  });
  await userEvent.clear(price);
  await userEvent.type(price, "250000");
  await userEvent.click(await button("Simpan"));
  await screen.findByText(
    "Belanja sudah dicatat: Susu, Biji kopi. Totalnya Rp 304.000.",
  );
  expect(sentTo("POST /api/stock/purchases")).toEqual({
    date: "2026-12-14",
    opening: false,
    shop: "Pasar Kosambi",
    note: "",
    lines: [
      { ingredientId: 2, quantity: 3000, price: 54_000 },
      { ingredientId: 1, quantity: 1000, price: 250_000 },
    ],
  });
  // The form is empty again for the next receipt.
  expect(field("Toko").value).toBe("");
  expect(screen.getAllByRole("group", { name: /^Baris/ })).toHaveLength(1);
});

test("writes down the stock that was there already", async () => {
  openPage("/stok/belanja/baru", tari);
  await heading("Nota");
  await userEvent.click(screen.getByRole("radio", { name: "Stok awal" }));
  await userEvent.clear(screen.getByLabelText("Tanggal"));
  await userEvent.type(screen.getByLabelText("Tanggal"), "2026-12-01");
  const first = within(screen.getByRole("group", { name: "Baris 1" }));
  await userEvent.selectOptions(first.getByLabelText("Bahan"), "Biji kopi");
  await userEvent.type(
    first.getByRole("textbox", { name: "Jumlah (gram)" }),
    "500",
  );
  await userEvent.type(
    first.getByRole("textbox", { name: "Harga total" }),
    "Rp 100.000",
  );

  answer("POST /api/stock/purchases", { status: 201, body: [openingCoffee] });
  await userEvent.click(await button("Simpan"));
  await screen.findByText(
    "Stok awal sudah dicatat: Biji kopi. Totalnya Rp 100.000.",
  );
  expect(sentTo("POST /api/stock/purchases")).toMatchObject({
    date: "2026-12-01",
    opening: true,
    lines: [{ ingredientId: 1, quantity: 500, price: 100_000 }],
  });
  // The next one is likely from the same day, and of the same kind.
  expect(screen.getByLabelText<HTMLInputElement>("Tanggal").value).toBe(
    "2026-12-01",
  );
  expect(
    screen.getByRole<HTMLInputElement>("radio", { name: "Stok awal" }).checked,
  ).toBe(true);
});

test("asks for an ingredient before the first purchase", async () => {
  answer("GET /api/ingredients", { body: [sugar] });
  openPage("/stok/belanja/baru", tari);
  await heading("Tambah bahan dulu");
});

test("cancels a purchase that was wrong", async () => {
  answer("GET /api/stock/purchases/21", { body: milkBought });
  openPage("/stok/belanja/21", tari);
  await screen.findByRole("heading", { name: /^Rp\s54\.000$/ });
  expect(screen.getByText("Rp 18.000 per liter")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Susu" }).getAttribute("href")).toBe(
    "/stok/bahan/2",
  );

  answer("PUT /api/stock/purchases/21/cancellation", {
    body: { ...wrong, id: 21 },
  });
  await userEvent.type(field("Alasan"), "Dobel");
  await userEvent.click(await button("Batalkan belanja"));
  await screen.findByText("Belanjanya sudah dibatalkan.");
  expect(sentTo("PUT /api/stock/purchases/21/cancellation")).toEqual({
    version: 1,
    reason: "Dobel",
  });
});

test("says so when a purchase is not there", async () => {
  refuse("GET /api/stock/purchases/99", 404, "Belanja ini tidak ditemukan.");
  openPage("/stok/belanja/99", tari);
  await heading("Belanja tidak ditemukan");
});

test("shows what came in to an ingredient, a month at a time", async () => {
  const december: IngredientHistory = {
    before: 0,
    after: 5000,
    movements: [
      {
        date: "2026-12-10",
        kind: "purchase",
        quantity: 2000,
        amount: 36_000,
        purchaseId: 23,
        balance: 5000,
      },
      {
        date: "2026-12-01",
        kind: "opening",
        quantity: 3000,
        amount: 54_000,
        purchaseId: 21,
        balance: 3000,
      },
    ],
  };
  answer("GET /api/ingredients/2/history?from=2026-12-01&to=2026-12-14", {
    body: december,
  });
  answer("GET /api/ingredients/2/history?from=2026-11-01&to=2026-11-30", {
    body: { before: 0, after: 0, movements: [] },
  });
  answer("GET /api/stock", {
    body: {
      date: "2026-12-14",
      value: 90_000,
      levels: [
        { ingredientId: 2, quantity: 5000, averagePrice: 18, value: 90_000 },
      ],
    },
  });
  openPage("/stok/bahan/2", tari);
  await screen.findByText("Sisa di awal bulan 0 ml, hari ini 5.000 ml.");
  expect(rowsOf("Riwayat")).toEqual([
    expect.stringMatching(/^Belanja.* · Rp 36\.000Sisa 5\.000 ml\+2\.000 ml$/),
    expect.stringMatching(
      /^Stok awal.* · Rp 54\.000Sisa 3\.000 ml\+3\.000 ml$/,
    ),
  ]);
  expect(screen.getByText("Rp 18.000 per liter")).toBeTruthy();

  await userEvent.click(screen.getByRole("link", { name: "Bulan sebelumnya" }));
  await screen.findByText("Tidak ada yang masuk atau keluar di bulan ini.");
});
