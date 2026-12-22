import type { Expense, ExpenseRow } from "@cerita-kopi/api";
import type { ReadRow, Row } from "@cerita-kopi/excel/format.ts";
import {
  expenseFormat,
  unitOf,
  type ExpenseKey,
} from "@cerita-kopi/excel/expenses.ts";
import { nameOfUnit } from "./units.ts";

/** The expenses that count, the oldest first, as a file has them. */
export function rowsOf(expenses: Expense[]): Row<ExpenseKey>[] {
  return expenses
    .filter(({ cancelled }) => !cancelled)
    .toReversed()
    .map(({ date, unit, category, description, amount }) => ({
      date,
      unit: nameOfUnit(unit),
      category,
      description: description || undefined,
      amount,
    }));
}

export const fileName = (month: string) =>
  `pengeluaran-cerita-kopi-${month}.xlsx`;

const headers = new Map(
  expenseFormat.columns.map(({ key, header }) => [key as string, header]),
);

/**
 * What the server gets, the line in the file of each row, and the rows whose
 * unit is not one.
 */
export function toImport(read: ReadRow<ExpenseKey>[]) {
  const rows: ExpenseRow[] = [];
  const lines: number[] = [];
  const mistakes: string[] = [];
  for (const row of read) {
    const unit = unitOf(String(row.unit ?? ""));
    if (!unit) {
      mistakes.push(
        `Baris ${row.line}, kolom ${headers.get("unit")}: Isi Kafe atau Reservasi.`,
      );
      continue;
    }
    lines.push(row.line);
    rows.push({
      date: String(row.date ?? ""),
      unit,
      category: String(row.category ?? ""),
      description: row.description?.toString(),
      amount: Number(row.amount ?? 0),
    });
  }
  return { rows, lines, mistakes };
}

/**
 * Says where in the file the server found a mistake, such as
 * "Baris 7, kolom Jumlah: ...". Other mistakes stay as they are.
 */
export function placeOf(field: string, message: string, lines: number[]) {
  const [, row, key] = /^rows\[(\d+)\]\.(\w+)$/.exec(field) ?? [];
  const line = lines[Number(row)];
  const header = headers.get(key);
  if (line === undefined || header === undefined) return message;
  return `Baris ${line}, kolom ${header}: ${message}`;
}
