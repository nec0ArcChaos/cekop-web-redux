import type { Batch, Ingredient, MenuRecipe } from "@cerita-kopi/api";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { heading, openPage, sari } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";

const coffee: Ingredient = {
  id: 1,
  version: 1,
  name: "Biji kopi",
  unit: "g",
  minimum: 0,
  active: true,
  usedIn: [],
};
const cup: Ingredient = {
  id: 2,
  version: 1,
  name: "Cup",
  unit: "pcs",
  minimum: 0,
  active: true,
  usedIn: [],
};
const base: Batch = {
  id: 11,
  version: 1,
  name: "Base latte",
  unit: "porsi",
  yield: 10,
  active: true,
  lines: [
    {
      ingredientId: 1,
      name: "Biji kopi",
      unit: "g",
      active: true,
      quantity: 150,
    },
  ],
  usedIn: [],
  cost: 30_000,
  unpriced: [],
};

const tubruk: MenuRecipe = {
  variantId: 21,
  version: 2,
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
    { ingredientId: 2, name: "Cup", unit: "pcs", active: true, quantity: 1 },
  ],
  cost: 3_750,
  unpriced: ["Cup"],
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
const toast: MenuRecipe = {
  ...latte,
  variantId: 31,
  category: "Makanan",
  product: "Roti bakar",
  variant: "",
  price: 15_000,
};
const old: MenuRecipe = {
  ...tubruk,
  variantId: 23,
  version: 1,
  product: "Kopi susu lama",
  price: 15_000,
  onMenu: false,
  unpriced: [],
};

const tari = {
  ...sari,
  id: 7,
  name: "Tari",
  username: "tari",
  permissions: ["stock" as const],
};

beforeEach(() => {
  answer("GET /api/menu-recipes", { body: [tubruk, latte, toast, old] });
  answer("GET /api/ingredients", { body: [coffee, cup] });
  answer("GET /api/batches", { body: [base] });
});

/** The titles and rows on the page, from top to bottom. */
async function listed(first: string) {
  await heading(first);
  const found = screen.getByRole("main").querySelectorAll("h2, li");
  return [...found].map(({ textContent }) =>
    textContent.replace(/\s+/g, " ").trim(),
  );
}

test("lists the menu with what one costs, and what has no recipe", async () => {
  openPage("/stok/resep", tari);
  expect(await listed("Kopi")).toEqual([
    "Kopi",
    "Kopi tubrukModal Rp 3.750 · Untung Rp 8.250 (69%)Belum ada harga: CupRp 12.000",
    "Latte, DinginBelum ada resepRp 22.000",
    "Makanan",
    "Roti bakarBelum ada resepRp 15.000",
    "Tidak dijual lagi",
    "Kopi susu lamaModal Rp 3.750 · Untung Rp 11.250 (75%)Rp 15.000",
  ]);
  expect(screen.getByText("1 dari 3")).toBeTruthy();
  expect(
    screen.getByText(
      /^2 menu belum punya resep, jadi bahannya belum berkurang/,
    ),
  ).toBeTruthy();
});

test("saves a new recipe copied from another item", async () => {
  openPage("/stok/resep/22", tari);
  await heading("Latte, Dingin");
  expect(screen.getByText("Dijual Rp 22.000")).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Perkiraan modal" })).toBeNull();

  await userEvent.selectOptions(
    screen.getByRole("combobox", { name: "Salin dari menu lain" }),
    "Kopi tubruk",
  );
  const second = within(screen.getByRole("group", { name: "Baris 2" }));
  expect(second.getByRole<HTMLSelectElement>("combobox").value).toBe(
    "ingredient-2",
  );
  await userEvent.click(second.getByRole("button", { name: /^Hapus/ }));
  const first = within(screen.getByRole("group", { name: "Baris 1" }));
  await userEvent.selectOptions(first.getByRole("combobox"), "Base latte");
  await userEvent.clear(first.getByRole("textbox", { name: "Jumlah (porsi)" }));
  await userEvent.type(
    first.getByRole("textbox", { name: "Jumlah (porsi)" }),
    "1",
  );

  answer("PUT /api/menu-recipes/22", {
    body: { ...latte, version: 1, lines: [base.lines[0]], cost: 3_000 },
  });
  await userEvent.click(screen.getByRole("button", { name: "Simpan resep" }));
  await screen.findByText(
    "Resepnya sudah disimpan. Penjualan berikutnya memakai resep ini.",
  );
  expect(sentTo("PUT /api/menu-recipes/22")).toEqual({
    version: 0,
    lines: [{ batchId: 11, quantity: 1 }],
  });

  // The next save goes on from the version that was saved.
  await userEvent.click(screen.getByRole("button", { name: "Simpan resep" }));
  await screen.findByText(
    "Resepnya sudah disimpan. Penjualan berikutnya memakai resep ini.",
  );
  expect(sentTo("PUT /api/menu-recipes/22")).toEqual({
    version: 1,
    lines: [{ batchId: 11, quantity: 1 }],
  });
});

test("shows what a recipe costs, and what the server refuses", async () => {
  openPage("/stok/resep/21", tari);
  await heading("Perkiraan modal");
  expect(screen.getByText("Rp 3.750").previousSibling?.textContent).toBe(
    "Modal 1 porsi",
  );
  expect(screen.getByText("Untung Rp 8.250 (69%)")).toBeTruthy();
  expect(
    screen.getByText("Cup, dihitung Rp0 sampai belanjanya dicatat"),
  ).toBeTruthy();

  const message = "Bahan ini tidak bisa dipilih lagi.";
  refuse("PUT /api/menu-recipes/21", 422, message, [
    { name: "lines[1].ingredientId", message },
  ]);
  await userEvent.click(screen.getByRole("button", { name: "Simpan resep" }));
  await screen.findByText(message);
  expect(sentTo("PUT /api/menu-recipes/21")).toEqual({
    version: 2,
    lines: [
      { ingredientId: 1, quantity: 15 },
      { ingredientId: 2, quantity: 1 },
    ],
  });
});

test("says when the item is not on the menu", async () => {
  openPage("/stok/resep/99", tari);
  await heading("Menu tidak ditemukan");
});
