import type { ExpenseUnit } from "@cerita-kopi/api";
import { unitNames } from "@cerita-kopi/excel/expenses.ts";

/** The units in the order they are shown, with the names from the files. */
export const unitOptions = (Object.keys(unitNames) as ExpenseUnit[]).map(
  (value) => ({ value, label: unitNames[value] }),
);

export const nameOfUnit = (unit: ExpenseUnit) => unitNames[unit];

/** The page with the expenses of a month, such as "2026-12". */
export const pageOfMonth = (month: string) => `/pengeluaran?bulan=${month}`;
