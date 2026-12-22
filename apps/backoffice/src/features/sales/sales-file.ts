import type { SalesFile } from "@cerita-kopi/api";
import { readFile, writeBook, type Format } from "@cerita-kopi/excel/format.ts";
import {
  salesBook,
  soldFormat,
  summaryFormat,
} from "@cerita-kopi/excel/sales.ts";

/** A sales file that someone chose, and what is in it. */
export type ChosenFile = {
  name: string;
  /** What the server gets. Missing if the file has mistakes. */
  sales?: SalesFile;
  /** The line on the sheet Terjual of each item. */
  lines: number[];
  /** What is wrong, one line each. */
  mistakes: string[];
};

/** Reads a file that the POS exported, or that someone filled in. */
export function readSalesFile(name: string, bytes: Uint8Array): ChosenFile {
  const summary = readFile(summaryFormat, bytes);
  const sold = readFile(soldFormat, bytes);
  const mistakes = [
    ...new Set([
      ...inSheet(summaryFormat, summary.mistakes),
      ...inSheet(soldFormat, sold.mistakes),
    ]),
  ];
  const lines = sold.rows.map(({ line }) => line);
  if (mistakes.length) return { name, lines, mistakes };

  if (summary.rows.length !== 1) {
    const mistake = summary.rows.length
      ? "Sheet Ringkasan hanya boleh berisi satu baris. Pakai satu file untuk setiap hari."
      : "Sheet Ringkasan belum diisi.";
    return { name, lines, mistakes: [mistake] };
  }
  const [day] = summary.rows;
  const count = (value: unknown) => (typeof value === "number" ? value : 0);
  const amount = (value: unknown) =>
    typeof value === "number" ? value : undefined;
  const sales: SalesFile = {
    date: String(day.day),
    orders: count(day.orders),
    total: count(day.total),
    discount: count(day.discount),
    cash: count(day.cash),
    qris: count(day.qris),
    cancelled: count(day.cancelled),
    cancelledTotal: count(day.cancelledTotal),
    opening: amount(day.opening),
    closing: amount(day.closing),
    key: day.key?.toString(),
    signature: day.signature?.toString(),
    items: sold.rows.map((row) => ({
      code: String(row.code),
      name: row.name?.toString(),
      price: count(row.price),
      quantity: count(row.quantity),
    })),
  };
  return { name, sales, lines, mistakes: [] };
}

/** "Sheet Terjual, baris 7, kolom Harga: ..." */
function inSheet(format: Format<string>, mistakes: string[]) {
  return mistakes.map((mistake) =>
    /^(Baris|Kolom) /.test(mistake)
      ? `Sheet ${format.title}, ${mistake[0].toLowerCase()}${mistake.slice(1)}`
      : mistake,
  );
}

/** The empty file for sales that were recorded without the POS. */
export const salesTemplate = () =>
  writeBook(salesBook, [
    { format: summaryFormat, rows: [] },
    { format: soldFormat, rows: [] },
  ]);

const headerOf = (format: Format<string>, key: string) =>
  format.columns.find((column) => column.key === key)?.header;

/** The server calls the day a date. The other names are the same. */
const summaryKeys: Record<string, string> = { date: "day" };

/**
 * Says where in the file the server found a mistake, such as
 * "Sheet Terjual, baris 7, kolom Kode: ...". Other mistakes stay as they are.
 */
export function placeOf(field: string, message: string, lines: number[]) {
  const item = /^days\[\d+\]\.items\[(\d+)\]\.(\w+)$/.exec(field);
  if (item) {
    const line = lines[Number(item[1])];
    const header = headerOf(soldFormat, item[2]);
    if (line !== undefined && header)
      return `Sheet Terjual, baris ${line}, kolom ${header}: ${message}`;
  }
  const day = /^days\[\d+\]\.(\w+)$/.exec(field);
  if (day) {
    const header = headerOf(summaryFormat, summaryKeys[day[1]] ?? day[1]);
    if (header) return `Sheet Ringkasan, kolom ${header}: ${message}`;
  }
  return message;
}
