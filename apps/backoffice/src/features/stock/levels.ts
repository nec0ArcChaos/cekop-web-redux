import type {
  Ingredient,
  StockLevel,
  StockOverview,
  StockUnit,
} from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";

/** The server has one for every ingredient, also one that was just added. */
export const levelOf = (stock: StockOverview, { id }: Ingredient) =>
  stock.levels.find(({ ingredientId }) => ingredientId === id) ?? {
    ingredientId: id,
    quantity: 0,
    value: 0,
  };

/** What needs attention about the stock of an ingredient. */
export type StockState = "minus" | "empty" | "low";

export function stateOf(
  { quantity }: StockLevel,
  { minimum }: Ingredient,
): StockState | undefined {
  if (quantity < 0) return "minus";
  if (quantity === 0) return "empty";
  if (quantity < minimum) return "low";
}

/** "± 3 hari lagi": how long what is left lasts, going by the last days. */
export const formatDaysLeft = (days: number) =>
  days < 1 ? "Kurang dari sehari lagi" : `± ${days} hari lagi`;

/** People know the price of a kilo or a litre, not of a gram. */
const priceUnits: Record<StockUnit, { per: number; label: string }> = {
  g: { per: 1000, label: "kg" },
  ml: { per: 1000, label: "liter" },
  pcs: { per: 1, label: "pcs" },
  porsi: { per: 1, label: "porsi" },
};

/** "Rp 18.000 per liter" for Rp 18 a millilitre. */
export function formatUnitPrice(price: number, unit: StockUnit) {
  const { per, label } = priceUnits[unit];
  return `${formatRupiah(price * per)} per ${label}`;
}
