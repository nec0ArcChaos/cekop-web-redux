import { writeFile, type Row } from "@cerita-kopi/excel/format.ts";
import { menuFormat, type MenuKey } from "@cerita-kopi/excel/menu.ts";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import {
  dika,
  menuItems,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import { readMenu } from "./menu-file.ts";
import { menuQuery, soldOutQuery } from "./menu.ts";
import { createQueryClient } from "../../app/query-client.ts";

beforeEach(async () => {
  await seedAccounts([dika, sari], dika);
});

/** The menu as the back office writes it. */
const fromBackOffice: Row<MenuKey>[] = [
  ...menuItems.map(({ code, category, product, variant, price }) => ({
    code,
    category,
    product,
    variant,
    price,
    active: true,
  })),
  {
    code: "M-0031",
    category: "Kopi",
    product: "Kopi lama",
    price: 9_000,
    active: false,
  },
];

const heading = (name: string | RegExp) =>
  screen.findByRole("heading", { name });
const tap = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole("button", { name }));
const textOf = (element: Element) => element.textContent.replace(/\s/g, " ");

/** The lines under a heading of the preview. */
const group = (title: string) =>
  [
    ...(screen
      .getByRole("heading", { name: title })
      .nextElementSibling?.querySelectorAll("li") ?? []),
  ].map(textOf);

async function choose(rows: Row<MenuKey>[], name = "menu-cerita-kopi.xlsx") {
  const file = new File([writeFile(menuFormat, rows) as BlobPart], name);
  await userEvent.upload(await screen.findByLabelText("Pilih file menu"), file);
  await heading(name);
}

const read = (query: typeof menuQuery | typeof soldOutQuery) =>
  createQueryClient().fetchQuery(query as typeof menuQuery);

test("brings the menu of the back office to the till", async () => {
  openApp();
  await heading("Belum ada menu");
  await userEvent.click(screen.getByRole("link", { name: "Impor menu" }));
  await screen.findByText("Belum ada menu.");

  await choose(fromBackOffice);
  await screen.findByText("File ini berisi 5 menu yang dijual.");
  expect(group("Belum ada harga, jadi belum bisa dijual")).toEqual([
    "Pisang goreng",
  ]);
  await tap("Pakai menu ini");
  await screen.findByText("Menu kasir sudah diganti.");
  expect(
    screen.getByText(/^5 menu dalam 2 kategori, dari menu-cerita-kopi\.xlsx\./)
      .textContent,
  ).toContain("Diimpor oleh Dika");
  expect((await read(menuQuery))?.items).toEqual(menuItems);

  await userEvent.click(screen.getByRole("link", { name: "Kasir" }));
  await heading("Menu");
  expect(screen.getByRole("button", { name: /^Latte, Dingin/ })).toBeTruthy();
  expect(screen.queryByText("Kopi lama")).toBeNull();
});

test("shows what changes, and keeps what has run out", async () => {
  await seedMenu(menuItems, ["M-0011", "M-0041"]);
  openApp("/menu");
  await screen.findByText(/^5 menu dalam 2 kategori/);

  const [panas, dingin, tubruk, , pisang] = fromBackOffice;
  await choose([
    { ...panas, price: 21_000 },
    { ...dingin, variant: "Es" },
    { ...tubruk, category: "Kopi tubruk" },
    { ...pisang, price: 10_000 },
    {
      code: "M-0061",
      category: "Teh",
      product: "Es teh",
      price: 8_000,
      active: true,
    },
  ]);
  expect(group("Baru")).toEqual(["Es teh, di Teh"]);
  expect(group("Harga berubah")).toEqual([
    "Latte, Panas: Rp 20.000 menjadi Rp 21.000",
    "Pisang goreng: Belum ada harga menjadi Rp 10.000",
  ]);
  expect(group("Nama atau kategori berubah")).toEqual([
    "Latte, Es: sebelumnya Latte, Dingin",
    "Tubruk: pindah dari Kopi ke Kopi tubruk",
  ]);
  expect(group("Tidak dijual lagi")).toEqual(["Roti bakar"]);

  await tap("Pakai menu ini");
  await screen.findByText("Menu kasir sudah diganti.");
  expect(await read(soldOutQuery)).toEqual(["M-0011"]);
});

test("says what is wrong in the file, and changes nothing", async () => {
  await seedMenu();
  openApp("/menu");
  const [panas, dingin, tubruk] = fromBackOffice;
  await choose([
    panas,
    { ...dingin, code: undefined },
    { ...tubruk, code: "M-0011" },
    { ...tubruk, code: "KP-1", price: "dua ribu" as unknown as number },
  ]);
  await screen.findByText(/^Menu kasir belum diganti/);
  expect(screen.getAllByRole("listitem").map(textOf)).toEqual([
    expect.stringMatching(/^Baris 3, kolom Kode: Wajib diisi/),
    "Baris 4, kolom Kode: Kode ini sudah dipakai di baris 2.",
    "Baris 5, kolom Harga: Isi dengan angka, misalnya 25000.",
  ]);
  expect(screen.queryByRole("button", { name: "Pakai menu ini" })).toBeNull();
  expect((await read(menuQuery))?.items).toEqual(menuItems);
});

test("reads only what is sold", () => {
  const { items, mistakes } = readMenu(
    writeFile(menuFormat, [{ ...fromBackOffice[5] }]),
  );
  expect(items).toEqual([]);
  expect(mistakes).toEqual(["Tidak ada menu yang dijual di file ini."]);
  expect(readMenu(new Uint8Array([1, 2, 3])).mistakes).toEqual([
    expect.stringMatching(/^File ini tidak bisa dibaca/),
  ]);
});
