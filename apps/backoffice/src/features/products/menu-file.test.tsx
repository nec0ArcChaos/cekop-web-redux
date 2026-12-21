import type { Category, MenuChanges } from "@cerita-kopi/api";
import { readFile, writeFile } from "@cerita-kopi/excel/format.ts";
import { menuFormat } from "@cerita-kopi/excel/menu.ts";
import { readXlsx, writeXlsx } from "@cerita-kopi/excel/xlsx.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, openPage, sari } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

const menu: Category[] = [
  {
    id: 1,
    name: "Kopi",
    products: [
      {
        id: 3,
        version: 1,
        name: "Latte",
        active: true,
        variants: [
          {
            id: 31,
            code: "M-0031",
            name: "Panas",
            price: 20_000,
            soldOut: false,
          },
          { id: 32, code: "M-0032", name: "Dingin", price: 0, soldOut: true },
        ],
      },
      {
        id: 4,
        version: 1,
        name: "=Mocha",
        active: false,
        variants: [
          { id: 41, code: "M-0041", name: "", price: 25_000, soldOut: false },
        ],
      },
    ],
  },
  { id: 2, name: "Non-kopi", products: [] },
];

const changes: MenuChanges = {
  products: [
    {
      name: "Caffè latte",
      category: "Kopi",
      new: false,
      oldName: "Latte",
      active: true,
      switched: false,
      variants: [
        { name: "Panas", new: false, oldPrice: 20_000, price: 21_000 },
        { name: "Es", new: false, oldName: "Dingin", oldPrice: 0, price: 0 },
      ],
    },
    {
      name: "Teh tarik",
      category: "Teh",
      new: true,
      active: true,
      switched: false,
      variants: [{ name: "", new: true, oldPrice: 0, price: 15_000 }],
    },
    {
      name: "=Mocha",
      category: "Non-kopi",
      new: false,
      oldCategory: "Kopi",
      active: true,
      switched: true,
      variants: [],
    },
  ],
  unchanged: 2,
  newCategories: ["Teh"],
};

let files: Blob[];

beforeEach(() => {
  answer("GET /api/menu", { body: menu });
  files = [];
  // jsdom has no files.
  URL.createObjectURL = (file: Blob | MediaSource) => {
    files.push(file as Blob);
    return "blob:menu";
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const downloaded = async () =>
  readXlsx(new Uint8Array(await files[0].arrayBuffer()));

const choose = async (bytes: Uint8Array, name = "menu.xlsx") => {
  const file = new File([bytes as BlobPart], name);
  await userEvent.upload(
    await screen.findByLabelText("Pilih file Excel"),
    file,
  );
};

test("downloads the menu for the cashier", async () => {
  openPage("/produk", { ...sari, permissions: [] });
  await userEvent.click(
    await screen.findByRole("button", { name: "Unduh menu" }),
  );
  expect(screen.queryByRole("link", { name: "Impor menu" })).toBeNull();

  const link = vi.mocked(HTMLAnchorElement.prototype.click).mock.contexts[0];
  expect((link as HTMLAnchorElement).download).toMatch(
    /^menu-cerita-kopi-\d{4}-\d\d-\d\d\.xlsx$/,
  );
  const sheets = await downloaded();
  expect([...sheets.keys()]).toEqual(["Petunjuk", "Menu"]);
  expect(sheets.get("Menu")).toEqual([
    ["Kode", "Kategori", "Produk", "Varian", "Harga", "Dijual"],
    ["M-0031", "Kopi", "Latte", "Panas", 20_000, "Ya"],
    ["M-0032", "Kopi", "Latte", "Dingin", 0, "Ya"],
    // Text, never a formula.
    ["M-0041", "Kopi", "=Mocha", null, 25_000, "Tidak"],
  ]);
});

test("shows what a menu file changes before saving it", async () => {
  answer("POST /api/menu/import", { body: changes });
  openPage("/produk", dika);
  await userEvent.click(
    await screen.findByRole("link", { name: "Impor menu" }),
  );

  await choose(
    writeFile(menuFormat, [
      {
        code: "m-0031",
        category: "Kopi",
        product: "Caffè latte",
        variant: "Panas",
        price: 21_000,
        active: true,
      },
      {
        code: "M-0032",
        category: "Kopi",
        product: "Caffè latte",
        variant: "Es",
        price: 0,
        active: true,
      },
      { category: "Teh", product: "Teh tarik", price: 15_000, active: true },
    ]),
  );

  await screen.findByText("Caffè latte");
  expect(sentTo("POST /api/menu/import")).toEqual({
    dryRun: true,
    rows: [
      {
        code: "m-0031",
        category: "Kopi",
        product: "Caffè latte",
        variant: "Panas",
        price: 21_000,
        active: true,
      },
      {
        code: "M-0032",
        category: "Kopi",
        product: "Caffè latte",
        variant: "Es",
        price: 0,
        active: true,
      },
      { category: "Teh", product: "Teh tarik", price: 15_000, active: true },
    ],
  });
  const shown = screen.getByRole("main").textContent.replace(/\s+/g, " ");
  for (const note of [
    "Dulu bernama Latte",
    "Panas: Rp 20.000 jadi Rp 21.000",
    "Varian Dingin jadi Es",
    "Baru di Teh",
    "Rp 15.000",
    "Pindah dari Kopi ke Non-kopi",
    "Dijual lagi",
    "Kategori baru: Teh.",
    "2 produk lain di file ini tetap sama.",
  ])
    expect(shown).toContain(note);

  await userEvent.click(
    screen.getByRole("button", { name: "Simpan perubahan" }),
  );
  await screen.findByText("Menu tersimpan.");
  expect(requestCount("POST /api/menu/import")).toBe(2);
  expect(sentTo("POST /api/menu/import")).not.toHaveProperty("dryRun");
});

test("points at the lines with mistakes", async () => {
  openPage("/produk/impor", dika);
  // Someone typed it themselves, with an empty line and a line of notes.
  await choose(
    writeXlsx([
      {
        name: "menu",
        rows: [
          ["Produk", "Kategori", "Harga", "Dijual"],
          ["Latte", "Kopi", "dua puluh ribu", "Ya"],
          [],
          ["Teh", "", 8000, "Ya"],
        ],
      },
    ]),
  );

  await screen.findByRole("alert");
  expect(
    within(screen.getByRole("main"))
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent),
  ).toEqual([
    "Baris 2, kolom Harga: Isi dengan angka, misalnya 25000.",
    "Baris 4, kolom Kategori: Wajib diisi.",
  ]);
  expect(requestCount("POST /api/menu/import")).toBe(0);
});

test("points at the lines that the server refused", async () => {
  refuse("POST /api/menu/import", 422, "Kode ini tidak dikenal.", [
    { name: "rows[1].code", message: "Kode ini tidak dikenal." },
  ]);
  openPage("/produk/impor", dika);
  await choose(
    writeXlsx([
      {
        name: "Menu",
        rows: [
          ["Kode", "Kategori", "Produk", "Harga", "Dijual"],
          [],
          ["", "Kopi", "Latte", 20_000, "Ya"],
          ["M-9999", "Kopi", "Mocha", 25_000, "Ya"],
        ],
      },
    ]),
  );

  expect(await screen.findByText(/^Baris 4, kolom Kode:/)).toHaveProperty(
    "textContent",
    "Baris 4, kolom Kode: Kode ini tidak dikenal.",
  );
});

test("says when a file is not a menu", async () => {
  openPage("/produk/impor", dika);
  await choose(new TextEncoder().encode("Kode,Harga"), "menu.xlsx");
  await screen.findByText(/File ini tidak bisa dibaca/);

  await choose(writeFile(menuFormat, []));
  await screen.findByText("File ini belum berisi menu.");
  expect(requestCount("POST /api/menu/import")).toBe(0);
});

test("has an empty file to fill in", async () => {
  openPage("/produk/impor", dika);
  await userEvent.click(
    await screen.findByRole("button", { name: "Unduh format kosong" }),
  );
  expect(
    readFile(menuFormat, new Uint8Array(await files[0].arrayBuffer())),
  ).toEqual({
    rows: [],
    mistakes: [],
  });
});

test("is only for those who manage products", async () => {
  openPage("/produk/impor", sari);
  await screen.findByRole("heading", { name: /akses/i });
});
