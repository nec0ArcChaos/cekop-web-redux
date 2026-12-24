import type { StockPurchaseLine } from "@cerita-kopi/api";
import { readRupiah } from "@cerita-kopi/ui/money.ts";
import { refuseField } from "@cerita-kopi/ui/refusal.ts";
import { readAmount } from "./quantity.ts";

/** The name of a field about one line of a purchase. */
export const purchaseField = (
  row: number,
  field: "ingredientId" | "packs" | "quantity" | "price",
) => `lines[${row}].${field}` as const;

export type PurchaseField = ReturnType<typeof purchaseField>;

/** Every line has an ingredient and a price, which the form makes sure of. */
export function readPurchaseLines(
  values: Partial<Record<PurchaseField, string>>,
): StockPurchaseLine[] {
  const lines: StockPurchaseLine[] = [];
  for (let row = 0; purchaseField(row, "ingredientId") in values; row++) {
    const price = values[purchaseField(row, "price")] ?? "";
    if (!/\d/.test(price)) {
      throw refuseField(
        purchaseField(row, "price"),
        "Tulis harganya, misalnya 25.000.",
      );
    }
    lines.push({
      ingredientId: Number(values[purchaseField(row, "ingredientId")]),
      quantity: readAmount(
        purchaseField(row, "quantity"),
        values[purchaseField(row, "quantity")],
      ),
      price: readRupiah(price),
    });
  }
  return lines;
}
