import type { MenuRecipe, RecipeLine } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";

/** What people call an item, such as "Latte, Dingin". */
export const nameOf = ({ product, variant }: MenuRecipe) =>
  variant ? `${product}, ${variant}` : product;

export const menuRecipePage = (variantId: number) => `/stok/resep/${variantId}`;

/** What is still sold and has a line in its recipe that passes the test. */
export const menuUsing = (
  menu: MenuRecipe[],
  uses: (line: RecipeLine) => boolean,
) => menu.filter(({ onMenu, lines }) => onMenu && lines.some(uses));

/** What is left of the price after the ingredients, and how much of it. */
export function marginOf({ price, cost }: MenuRecipe) {
  const margin = price - cost;
  return {
    margin,
    share: price > 0 ? Math.round((margin / price) * 100) : undefined,
  };
}

/** "Untung Rp 16.500 (75%)". */
export function formatMargin(item: MenuRecipe) {
  const { margin, share } = marginOf(item);
  const part = share === undefined ? "" : ` (${share}%)`;
  return `${margin < 0 ? "Rugi" : "Untung"} ${formatRupiah(Math.abs(margin))}${part}`;
}

/** The menu in its order, a category at a time. */
export function byCategory(menu: MenuRecipe[]) {
  const categories = new Map<string, MenuRecipe[]>();
  for (const item of menu) {
    categories.set(item.category, [
      ...(categories.get(item.category) ?? []),
      item,
    ]);
  }
  return [...categories];
}
