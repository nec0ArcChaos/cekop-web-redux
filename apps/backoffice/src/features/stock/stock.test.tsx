import type {
  Batch,
  Ingredient,
  MenuRecipe,
  StockOverview,
} from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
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
  usedIn: [{ id: 11, name: "Base Pacar" }],
};
const milk: Ingredient = {
  id: 2,
  version: 3,
  name: "Susu",
  unit: "ml",
  packSize: 1000,
  minimum: 0,
  active: true,
  usedIn: [{ id: 11, name: "Base Pacar" }],
};
const sugar: Ingredient = {
  id: 3,
  version: 1,
  name: "Gula aren",
  unit: "g",
  minimum: 0,
  active: false,
  usedIn: [{ id: 10, name: "Gula aren cair" }],
};
const syrup: Batch = {
  id: 10,
  version: 1,
  name: "Gula aren cair",
  unit: "ml",
  yield: 1200,
  active: true,
  lines: [
    {
      ingredientId: 3,
      name: "Gula aren",
      unit: "g",
      active: false,
      quantity: 1000,
    },
  ],
  usedIn: [{ id: 11, name: "Base Pacar" }],
  cost: 0,
  unpriced: ["Gula aren"],
};
const base: Batch = {
  id: 11,
  version: 2,
  name: "Base Pacar",
  unit: "porsi",
  yield: 8,
  active: true,
  lines: [
    {
      ingredientId: 1,
      name: "Biji kopi",
      unit: "g",
      active: true,
      quantity: 144,
    },
    { ingredientId: 2, name: "Susu", unit: "ml", active: true, quantity: 1000 },
    {
      batchId: 10,
      name: "Gula aren cair",
      unit: "ml",
      active: true,
      quantity: 120,
    },
  ],
  usedIn: [],
  // 18 g of coffee and 125 ml of milk a portion. The sugar has no price.
  cost: 54_000,
  unpriced: ["Gula aren"],
};

const tubruk: MenuRecipe = {
  variantId: 21,
  version: 1,
  category: "Kopi",
  product: "Kopi tubruk",
  variant: "",
  price: 12_000,
  onMenu: true,
  lines: [
    {
      ingredientId: 1,
      name: "Biji kopi",
      unit: "g",
      active: true,
      quantity: 15,
    },
  ],
  cost: 3750,
  unpriced: [],
  savedBy: "Tari",
  savedAt: "2026-12-10T03:00:00Z",
};
const latte: MenuRecipe = {
  variantId: 22,
  version: 0,
  category: "Kopi",
  product: "Latte",
  variant: "Dingin",
  price: 22_000,
  onMenu: true,
  lines: [],
  cost: 0,
  unpriced: [],
};

const stock: StockOverview = {
  date: "2026-12-14",
  value: 300_000,
  levels: [
    {
      ingredientId: 1,
      quantity: 1200,
      averagePrice: 250,
      value: 300_000,
      daysLeft: 6,
    },
    { ingredientId: 3, quantity: 0, value: 0 },
    { ingredientId: 2, quantity: -500, averagePrice: 18, value: 0 },
  ],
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
  answer("GET /api/ingredients", { body: [coffee, sugar, milk] });
  answer("GET /api/batches", { body: [base, syrup] });
  answer("GET /api/stock", { body: stock });
  answer("GET /api/menu-recipes", { body: [tubruk, latte] });
  answer("GET /api/ingredients/1/history", {
    body: { before: 0, after: 1200, movements: [] },
  });
});

const button = (name: string) => screen.findByRole("button", { name });
const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });

/** The titles and rows on the page, from top to bottom. */
async function listed(first: string) {
  await heading(first);
  const found = screen.getByRole("main").querySelectorAll("h2, li");
  return [...found].map(({ textContent }) =>
    textContent.replace(/\s+/g, " ").trim(),
  );
}

test("shows the stock in the menu of whoever may look after it", async () => {
  openPage("/", tari);
  const links = await screen.findAllByRole("link", { name: "Stok" });
  await userEvent.click(links[0]);
  await heading("Bahan");
});

test("keeps the stock from others", async () => {
  openPage("/stok", sari);
  await heading("Kamu belum punya akses ke halaman ini");
  expect(screen.queryByRole("link", { name: "Stok" })).toBeNull();
  expect(requestCount("GET /api/ingredients")).toBe(0);
});

test("lists what is left, with what has to be bought first", async () => {
  openPage("/stok", tari);
  await screen.findByText("1 menu belum punya resep");
  expect(await listed("Perlu dibeli")).toEqual([
    "Pemakaian",
    "Resep menu1 menu belum punya resep",
    "Belanja",
    "Batch",
    "Perlu dibeli",
    "SusuMinus-500 ml",
    "Bahan",
    "Biji kopiSenilai Rp 300.000 · ± 6 hari lagi1.200 gram",
    "Tidak dipakai lagi",
    "Gula aren0 gram",
  ]);
  expect(screen.getByText("Rp 300.000", { selector: "p" })).toBeTruthy();
});

test("warns about what is running low or gone", async () => {
  answer("GET /api/stock", {
    body: {
      ...stock,
      levels: [
        { ingredientId: 1, quantity: 499, averagePrice: 250, value: 124_750 },
        { ingredientId: 2, quantity: 0, averagePrice: 18, value: 0 },
      ],
    },
  });
  openPage("/stok", tari);
  expect((await listed("Perlu dibeli")).slice(4)).toEqual([
    "Perlu dibeli",
    "Biji kopiMenipisSenilai Rp 124.750499 gram",
    "SusuHabis0 ml",
    "Tidak dipakai lagi",
    "Gula aren0 gram",
  ]);
});

test("adds one ingredient after another", async () => {
  openPage("/stok/bahan/baru", tari);
  await userEvent.click(await button("Tambah bahan"));
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(1);

  await userEvent.type(field("Nama"), "Susu oat");
  await userEvent.selectOptions(screen.getByLabelText("Satuan"), "ml");
  expect(screen.getByText(/^Dalam ml, misalnya 1000/)).toBeTruthy();
  await userEvent.type(field("Isi per kemasan"), "satu liter");
  await userEvent.click(await button("Tambah bahan"));
  await screen.findByText("Tulis angka di atas 0, misalnya 12,5.");
  expect(requestCount("POST /api/ingredients")).toBe(0);

  const message = "Sudah ada bahan dengan nama ini.";
  refuse("POST /api/ingredients", 422, message, [{ name: "name", message }]);
  await userEvent.clear(field("Isi per kemasan"));
  await userEvent.type(field("Isi per kemasan"), "1.000");
  await userEvent.type(field("Batas stok menipis"), "2.500,5");
  await userEvent.click(await button("Tambah bahan"));
  await screen.findByText(message);

  answer("POST /api/ingredients", {
    status: 201,
    body: { ...milk, id: 4, name: "Susu oat" },
  });
  await userEvent.click(await button("Tambah bahan"));
  await screen.findByText("Susu oat sudah ditambahkan.");
  expect(sentTo("POST /api/ingredients")).toEqual({
    name: "Susu oat",
    unit: "ml",
    packSize: 1000,
    minimum: 2500.5,
  });
  // The form is empty again for the next one.
  expect(field("Nama").value).toBe("");
});

test("shows an ingredient with the batches and the menu that use it", async () => {
  openPage("/stok/bahan/1", tari);
  await heading("Biji kopi");
  await screen.findByText("Rp 250.000 per kg");
  expect(screen.getByText("Rp 300.000").previousSibling?.textContent).toBe(
    "Nilai",
  );
  expect(screen.getByText("500 gram").previousSibling?.textContent).toBe(
    "Batas stok menipis",
  );
  expect(
    screen.getByRole("link", { name: /^Base Pacar/ }).getAttribute("href"),
  ).toBe("/stok/batch/11");
  expect(
    (await screen.findByRole("link", { name: /^Kopi tubruk/ })).getAttribute(
      "href",
    ),
  ).toBe("/stok/resep/21");

  answer("PUT /api/ingredients/1/active", { status: 204 });
  await userEvent.click(await button("Tidak dipakai lagi"));
  await screen.findByText("Biji kopi tidak dipakai lagi.");
  expect(sentTo("PUT /api/ingredients/1/active")).toEqual({ active: false });
});

test("changes an ingredient with the version it started from", async () => {
  openPage("/stok/bahan/2/ubah", tari);
  await heading("Ubah bahan");
  expect(field("Isi per kemasan").value).toBe("1.000");
  expect(field("Batas stok menipis").value).toBe("");

  answer("PUT /api/ingredients/2", { body: { ...milk, version: 4 } });
  await userEvent.clear(field("Nama"));
  await userEvent.type(field("Nama"), "Susu segar");
  await userEvent.click(await button("Simpan"));
  await heading("Susu");
  expect(sentTo("PUT /api/ingredients/2")).toEqual({
    version: 3,
    name: "Susu segar",
    unit: "ml",
    packSize: 1000,
    minimum: 0,
  });
});

test("shows what each portion of a batch takes", async () => {
  openPage("/stok/batch/11", tari);
  expect(await listed("Resep 1 batch")).toEqual([
    "Resep 1 batch",
    "Biji kopi18 gram per porsi144 gram",
    "Susu125 ml per porsi1.000 ml",
    "Gula aren cair15 ml per porsi120 ml",
    "Perkiraan modal",
    "Dipakai di",
    "Tidak dipakai lagi?",
  ]);
  expect(screen.getByText("1 batch = 8 porsi")).toBeTruthy();
  expect(screen.getByText("Rp 54.000").previousSibling?.textContent).toBe(
    "1 batch",
  );
  expect(screen.getByText("Rp 6.750 per porsi")).toBeTruthy();
  expect(
    screen.getByText("Gula aren, dihitung Rp0 sampai belanjanya dicatat"),
  ).toBeTruthy();
});

test("adds a batch with ingredients and another batch in it", async () => {
  openPage("/stok/batch", tari);
  await userEvent.click(
    await screen.findByRole("link", { name: "Tambah batch" }),
  );
  await heading("Resep batch");

  await userEvent.type(field("Nama"), "Base Mantan");
  await userEvent.type(field("Hasil 1 batch"), "10");
  const first = within(screen.getByRole("group", { name: "Baris 1" }));
  // A switched-off ingredient cannot be chosen for a new line.
  expect(first.queryByRole("option", { name: "Gula aren" })).toBeNull();
  await userEvent.selectOptions(
    first.getByLabelText("Bahan atau batch"),
    "Susu",
  );
  expect(first.getByRole("textbox", { name: "Jumlah (ml)" })).toBeTruthy();
  await userEvent.type(
    first.getByRole("textbox", { name: "Jumlah (ml)" }),
    "800",
  );

  await userEvent.click(await button("Tambah baris"));
  const second = within(screen.getByRole("group", { name: "Baris 2" }));
  await userEvent.selectOptions(
    second.getByLabelText("Bahan atau batch"),
    "Gula aren cair",
  );
  await userEvent.type(
    second.getByRole("textbox", { name: "Jumlah (ml)" }),
    "100",
  );
  await userEvent.click(await button("Tambah baris"));
  await userEvent.click(await button("Hapus Baris 3"));

  const message = "Gula aren cair sudah memakai batch ini.";
  refuse("POST /api/batches", 422, message, [
    { name: "lines[1].batchId", message },
  ]);
  await userEvent.click(await button("Tambah batch"));
  // The mistake is next to the field that chooses it.
  await second.findByText(message);

  const added = { ...base, id: 12, name: "Base Mantan" };
  answer("POST /api/batches", { status: 201, body: added });
  answer("GET /api/batches", { body: [added, base, syrup] });
  await userEvent.click(await button("Tambah batch"));
  await heading("Base Mantan");
  expect(sentTo("POST /api/batches")).toEqual({
    name: "Base Mantan",
    unit: "porsi",
    yield: 10,
    lines: [
      { ingredientId: 2, quantity: 800 },
      { batchId: 10, quantity: 100 },
    ],
  });
});

test("keeps what is switched off only in a recipe that has it", async () => {
  openPage("/stok/batch/10/ubah", tari);
  await heading("Ubah batch");
  const first = within(screen.getByRole("group", { name: "Baris 1" }));
  expect(first.getByRole<HTMLSelectElement>("combobox").value).toBe(
    "ingredient-3",
  );
  expect(
    first.getByRole("option", { name: "Gula aren (tidak dipakai lagi)" }),
  ).toBeTruthy();
  // A batch cannot go into itself.
  expect(first.queryByRole("option", { name: "Gula aren cair" })).toBeNull();

  await userEvent.click(await button("Tambah baris"));
  const second = within(screen.getByRole("group", { name: "Baris 2" }));
  expect(second.queryByRole("option", { name: /Gula aren \(/ })).toBeNull();
  expect(second.getByRole("option", { name: "Base Pacar" })).toBeTruthy();
});

test("asks for an ingredient before the first batch", async () => {
  answer("GET /api/ingredients", { body: [sugar] });
  openPage("/stok/batch/baru", dika);
  await heading("Tambah bahan dulu");
  expect(
    screen.getByRole("link", { name: "Tambah bahan" }).getAttribute("href"),
  ).toBe("/stok/bahan/baru");
});
