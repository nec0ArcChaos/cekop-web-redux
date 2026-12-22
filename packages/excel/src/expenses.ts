import type { Format } from "./format.ts";

export type ExpenseKey =
  "date" | "unit" | "category" | "description" | "amount";

export type Unit = "cafe" | "reservations";

/** How the units are written in the file. */
export const unitNames: Record<Unit, string> = {
  cafe: "Kafe",
  reservations: "Reservasi",
};

/** Expenses, filled in by hand or downloaded from the back office. */
export const expenseFormat: Format<ExpenseKey> = {
  title: "Pengeluaran",
  file: "pengeluaran",
  about: [
    "Satu baris untuk setiap pengeluaran, misalnya belanja bahan baku, tagihan listrik, atau gaji.",
    "Waktu diimpor, baris yang sama persis dengan pengeluaran yang sudah ada dilewati. Jadi file yang sama boleh diimpor lagi setelah ditambah barisnya.",
  ],
  columns: [
    {
      key: "date",
      header: "Tanggal",
      kind: "date",
      required: true,
      width: 12,
      note: "Hari uangnya keluar. Paling lambat hari ini.",
    },
    {
      key: "unit",
      header: "Untuk",
      kind: "text",
      required: true,
      width: 11,
      note: `${unitNames.cafe} atau ${unitNames.reservations}, bagian yang membayar pengeluaran ini.`,
    },
    {
      key: "category",
      header: "Kategori",
      kind: "text",
      required: true,
      width: 16,
      note: "Misalnya Bahan baku, Listrik, atau Gaji. Kategori yang belum ada dibuat otomatis.",
    },
    {
      key: "description",
      header: "Keterangan",
      kind: "text",
      width: 40,
      note: "Misalnya Susu 10 liter. Boleh kosong.",
    },
    {
      key: "amount",
      header: "Jumlah",
      kind: "money",
      required: true,
      width: 14,
      note: "Uang yang keluar.",
    },
  ],
};

const unitWords: Record<string, Unit> = {
  kafe: "cafe",
  cafe: "cafe",
  café: "cafe",
  reservasi: "reservations",
  reservations: "reservations",
};

/** The unit written in a cell, or undefined if it is not one. */
export const unitOf = (text: string): Unit | undefined =>
  unitWords[text.trim().toLowerCase()];
