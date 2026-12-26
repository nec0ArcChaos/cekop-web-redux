import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import type { SheetRow } from "../receipt/sheet.ts";
import type { compareCash } from "./cash.ts";

/** What should be in the drawer, and what was counted. */
export function cashRows(cash: ReturnType<typeof compareCash>): SheetRow[] {
  const { opening, closing, sold, expected, difference } = cash;
  const rows: SheetRow[] = [];
  if (opening) rows.push(money("Uang awal", opening.amount));
  rows.push(money("Penjualan tunai", sold));
  if (expected !== undefined) rows.push(money("Seharusnya", expected));
  if (closing) rows.push(money("Dihitung", closing.amount));
  if (difference !== undefined) {
    rows.push({
      name: "Selisih",
      value: nameOfDifference(difference),
      outcome: difference === 0 ? "right" : "wrong",
    });
  }
  return rows;
}

const money = (name: string, amount: number): SheetRow => ({
  name,
  value: formatRupiah(amount),
});

function nameOfDifference(difference: number): string {
  if (difference === 0) return "Sesuai";
  return `${difference < 0 ? "Kurang" : "Lebih"} ${formatRupiah(Math.abs(difference))}`;
}
