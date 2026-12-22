import type { ImportedDay, User } from "@cerita-kopi/api";
import { writeBook, type Row } from "@cerita-kopi/excel/format.ts";
import {
  salesBook,
  soldFormat,
  summaryFormat,
} from "@cerita-kopi/excel/sales.ts";
import { readXlsx } from "@cerita-kopi/excel/xlsx.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

/** Imports the files from the POS, and nothing else. */
const lina: User = {
  ...sari,
  id: 9,
  name: "Lina",
  username: "lina",
  permissions: ["sales"],
};

const KEY = "910C-75D1-2EC7-8E8D";

/** A file as the POS exports it. */
function posFile(day: string, items: Row<string>[] = sold) {
  return writeBook(salesBook, [
    {
      format: summaryFormat,
      rows: [
        {
          day,
          orders: 3,
          total: 64_500,
          discount: 5_000,
          cash: 40_000,
          qris: 24_500,
          cancelled: 1,
          cancelledTotal: 12_500,
          opening: 100_000,
          key: KEY,
          signature: "abc=",
        },
      ],
    },
    { format: soldFormat, rows: items },
  ]);
}

const sold = [
  { code: "M-0021", name: "Tubruk", price: 12_500, quantity: 2, total: 25_000 },
  { code: "M-0011", name: "Latte", price: 22_000, quantity: 2, total: 44_000 },
];

/** What the server gets from that file. */
const sent = (date: string) => ({
  date,
  orders: 3,
  total: 64_500,
  discount: 5_000,
  cash: 40_000,
  qris: 24_500,
  cancelled: 1,
  cancelledTotal: 12_500,
  opening: 100_000,
  key: KEY,
  signature: "abc=",
  items: [
    { code: "M-0021", name: "Tubruk", price: 12_500, quantity: 2 },
    { code: "M-0011", name: "Latte", price: 22_000, quantity: 2 },
  ],
});

const imported = (date: string, other: Partial<ImportedDay> = {}) => ({
  date,
  key: { code: KEY, name: "Tablet kasir" },
  quantity: 4,
  total: 64_500,
  unknown: [],
  unchanged: false,
  ...other,
});

const files: Blob[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  files.length = 0;
  URL.createObjectURL = (file: Blob | MediaSource) => {
    files.push(file as Blob);
    return "blob:penjualan";
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const choose = async (...chosen: { name: string; bytes: Uint8Array }[]) => {
  await userEvent.upload(
    await screen.findByLabelText("Pilih file Excel"),
    chosen.map(({ name, bytes }) => new File([bytes as BlobPart], name)),
  );
};

const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

/** The files on the page, from top to bottom. */
async function listed() {
  const section = (await heading("File yang dipilih")).closest("section");
  const rows = within(section as HTMLElement).getAllByRole("listitem");
  return rows.filter((row) => row.parentElement?.closest("li") === null);
}

test("imports a file from the POS", async () => {
  answer("POST /api/sales/import", { body: [imported("2026-12-13")] });
  openPage("/penjualan/impor", lina);
  await heading("Impor penjualan");
  expect(screen.queryByRole("button", { name: "Unduh format kosong" })).toBe(
    null,
  );

  await choose({
    name: "penjualan-2026-12-13.xlsx",
    bytes: posFile("2026-12-13"),
  });
  const save = await screen.findByRole("button", {
    name: "Simpan 1 penjualan",
  });
  expect(sentTo("POST /api/sales/import")).toEqual({
    days: [sent("2026-12-13")],
    dryRun: true,
  });
  expect((await listed()).map(textOf)).toEqual([
    "Minggu, 13 Desember 2026penjualan-2026-12-13.xlsx" +
      `DariKasir, Tablet kasir (${KEY})` +
      "Terjual4 porsiTotalRp 64.500HasilnyaPenjualan baru.",
  ]);

  await userEvent.click(save);
  await screen.findByText("1 penjualan tersimpan.");
  expect(sentTo("POST /api/sales/import")).toEqual({
    days: [sent("2026-12-13")],
  });
  expect(requestCount("POST /api/sales/import")).toBe(2);
});

test("says what a file replaces, and skips what is there already", async () => {
  const replaces = {
    manual: true,
    total: 50_000,
    savedBy: "Fajar",
    savedAt: "2026-12-13T16:00:00Z",
  };
  answer("POST /api/sales/import", {
    body: [imported("2026-12-13", { replaces, unknown: ["M-0099"] })],
  });
  openPage("/penjualan/impor", lina);
  await choose({ name: "a.xlsx", bytes: posFile("2026-12-13") });
  const [row] = await listed();
  expect(textOf(row)).toContain(
    "Tidak ada di menuM-0099. Namanya diambil dari file.",
  );
  expect(textOf(row)).toContain(
    "HasilnyaMengganti penjualan yang diisi manual sebesar Rp 50.000, yang diimpor Fajar, 13 Des jam 23:00.",
  );

  answer("POST /api/sales/import", {
    body: [imported("2026-12-13", { unchanged: true })],
  });
  await choose({ name: "a.xlsx", bytes: posFile("2026-12-13") });
  await screen.findByText("Tidak ada yang berubah.");
  expect(textOf((await listed())[0])).toContain(
    "HasilnyaSudah tersimpan persis seperti ini, jadi dilewati.",
  );
  expect(screen.queryByRole("button", { name: /^Simpan/ })).toBeNull();
});

test("points at mistakes in the file before sending it", async () => {
  openPage("/penjualan/impor", lina);
  const wrong = posFile("2026-12-13", [
    { code: "M-0021", price: "dua ribu", quantity: 2 },
  ]);
  await choose(
    { name: "salah.xlsx", bytes: wrong },
    { name: "bukan.xlsx", bytes: new TextEncoder().encode("halo") },
  );
  await screen.findByText(
    "Belum ada yang bisa disimpan. Perbaiki filenya, lalu pilih lagi.",
  );
  expect((await listed()).map(textOf)).toEqual([
    "salah.xlsxSheet Terjual, baris 2, kolom Harga: Isi dengan angka, misalnya 25000.",
    "bukan.xlsxFile ini tidak bisa dibaca. Pilih file Excel (.xlsx), atau simpan ulang filenya sebagai .xlsx.",
  ]);
  expect(requestCount("POST /api/sales/import")).toBe(0);
});

test("shows where the server found a mistake", async () => {
  refuse("POST /api/sales/import", 422, "Ada isian yang belum benar.", [
    { name: "days[0].items[1].code", message: "Kode ini tidak ada di menu." },
    { name: "days[0].signature", message: "Tanda tangannya tidak cocok." },
  ]);
  openPage("/penjualan/impor", lina);
  await choose({ name: "a.xlsx", bytes: posFile("2026-12-13") });
  await screen.findByText(
    "Belum ada yang bisa disimpan. Perbaiki filenya, lalu pilih lagi.",
  );
  expect(textOf((await listed())[0])).toBe(
    "Minggu, 13 Desember 2026a.xlsx" +
      "Sheet Terjual, baris 3, kolom Kode: Kode ini tidak ada di menu." +
      "Sheet Ringkasan, kolom Tanda tangan: Tanda tangannya tidak cocok.",
  );
});

test("imports several files at once, without the ones with mistakes", async () => {
  answer("POST /api/sales/import", { body: [imported("2026-12-12")] });
  openPage("/penjualan/impor", lina);
  await choose(
    { name: "penjualan-2026-12-12.xlsx", bytes: posFile("2026-12-12") },
    { name: "penjualan-2026-12-13.xlsx", bytes: posFile("2026-12-13") },
    { name: "salinan.xlsx", bytes: posFile("2026-12-12") },
  );
  const save = await screen.findByRole("button", {
    name: "Simpan 2 penjualan",
  });
  expect(
    screen.getByText("1 file ada kesalahannya dan tidak ikut disimpan."),
  ).toBeTruthy();
  expect(textOf((await listed())[2])).toBe(
    "salinan.xlsxTanggalnya sama dengan file penjualan-2026-12-12.xlsx. Pilih salah satu.",
  );
  expect(requestCount("POST /api/sales/import")).toBe(2);

  await userEvent.click(save);
  await screen.findByText("2 penjualan tersimpan.");
  expect(sentTo("POST /api/sales/import")).toEqual({
    days: [sent("2026-12-12"), sent("2026-12-13")],
  });
});

test("lets finance import what was filled in by hand", async () => {
  answer("POST /api/sales/import", {
    body: [imported("2026-12-13", { key: undefined })],
  });
  openPage("/penjualan/impor", dika);
  await userEvent.click(
    await screen.findByRole("button", { name: "Unduh format kosong" }),
  );
  const sheets = readXlsx(new Uint8Array(await files[0].arrayBuffer()));
  expect([...sheets.keys()]).toEqual(["Petunjuk", "Ringkasan", "Terjual"]);
  expect(sheets.get("Terjual")).toEqual([
    ["Kode", "Menu", "Harga", "Jumlah", "Total"],
  ]);

  const byHand = writeBook(salesBook, [
    { format: summaryFormat, rows: [{ day: "13/12/2026", total: 25_000 }] },
    {
      format: soldFormat,
      rows: [{ code: "M-0021", price: 12_500, quantity: 2 }],
    },
  ]);
  await choose({ name: "manual.xlsx", bytes: byHand });
  await screen.findByRole("button", { name: "Simpan 1 penjualan" });
  expect(sentTo("POST /api/sales/import")).toEqual({
    days: [
      {
        date: "2026-12-13",
        orders: 0,
        total: 25_000,
        discount: 0,
        cash: 0,
        qris: 0,
        cancelled: 0,
        cancelledTotal: 0,
        items: [{ code: "M-0021", price: 12_500, quantity: 2 }],
      },
    ],
    dryRun: true,
  });
  expect(textOf((await listed())[0])).toContain("DariDiisi manual");
});

test("says if a file has more than one day", async () => {
  const two = writeBook(salesBook, [
    {
      format: summaryFormat,
      rows: [
        { day: "2026-12-12", total: 0 },
        { day: "2026-12-13", total: 0 },
      ],
    },
    { format: soldFormat, rows: [] },
  ]);
  openPage("/penjualan/impor", lina);
  await choose({ name: "dua.xlsx", bytes: two });
  expect(textOf((await listed())[0])).toBe(
    "dua.xlsxSheet Ringkasan hanya boleh berisi satu baris. Pakai satu file untuk setiap hari.",
  );
});
