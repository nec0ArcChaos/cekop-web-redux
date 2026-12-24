import type { StockUnit } from "@cerita-kopi/api";
import { refuseField } from "@cerita-kopi/ui/refusal.ts";

/** How a unit is written after an amount. */
export const unitLabels: Record<StockUnit, string> = {
  g: "gram",
  ml: "ml",
  pcs: "pcs",
  porsi: "porsi",
};

const number = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 });

/** "1.250,5 ml", or only the number without a unit. */
export function formatQuantity(quantity: number, unit?: StockUnit) {
  const written = number.format(quantity);
  return unit ? `${written} ${unitLabels[unit]}` : written;
}

/**
 * Reads an amount as people write it: 12,5 or 12.5 for twelve and a half, and
 * 1.000 for a thousand. Anything else is NaN.
 */
export function readQuantity(text: string): number {
  const written = text.replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(written)) return NaN;
  if (written.includes(",")) {
    const [whole, decimals, ...more] = written.split(",");
    if (more.length > 0 || !isGrouped(whole)) return NaN;
    return Number(`${whole.replaceAll(".", "")}.${decimals}`);
  }
  return isGrouped(written)
    ? Number(written.replaceAll(".", ""))
    : Number(written);
}

/** Whether dots split a number into thousands, as in 12.000.000. */
function isGrouped(whole: string) {
  return /^\d{1,3}(\.\d{3})*$/.test(whole) || !whole.includes(".");
}

/** Reads an amount above 0 from a field of a form, or refuses it there. */
export function readAmount(field: string, text = ""): number {
  const quantity = readQuantity(text);
  if (!(quantity > 0)) {
    throw refuseField(field, "Tulis angka di atas 0, misalnya 12,5.");
  }
  return quantity;
}
