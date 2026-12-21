import type { Category, MenuRow } from "@cerita-kopi/api";
import type { ReadRow, Row } from "@cerita-kopi/excel/format.ts";
import { menuFormat, type MenuKey } from "@cerita-kopi/excel/menu.ts";

/** One row for every variant, in the order of the menu. */
export function rowsOf(categories: Category[]): Row<MenuKey>[] {
  return categories.flatMap(({ name: category, products }) =>
    products.flatMap(({ name: product, active, variants }) =>
      variants.map(({ code, name: variant, price }) => ({
        code,
        category,
        product,
        variant,
        price,
        active,
      })),
    ),
  );
}

export const fileName = (date: string) => `menu-cerita-kopi-${date}.xlsx`;

/** What the server gets, and the line in the file of each row. */
export function toImport(rows: ReadRow<MenuKey>[]) {
  return {
    lines: rows.map(({ line }) => line),
    rows: rows.map((row): MenuRow => ({
      code: row.code?.toString(),
      category: String(row.category ?? ""),
      product: String(row.product ?? ""),
      variant: row.variant?.toString(),
      price: Number(row.price ?? 0),
      active: row.active === true,
    })),
  };
}

const headers = new Map(
  menuFormat.columns.map(({ key, header }) => [key as string, header]),
);

/**
 * Says where in the file the server found a mistake, such as
 * "Baris 7, kolom Kode: ...". Other mistakes stay as they are.
 */
export function placeOf(field: string, message: string, lines: number[]) {
  const [, row, key] = /^rows\[(\d+)\]\.(\w+)$/.exec(field) ?? [];
  const line = lines[Number(row)];
  const header = headers.get(key);
  if (line === undefined || header === undefined) return message;
  return `Baris ${line}, kolom ${header}: ${message}`;
}
