import type { Category, ItemTotal } from "@cerita-kopi/api";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";

/** A menu item with how many were sold, then and in the period before. */
export type RankedItem = {
  code: string;
  /** Empty if the menu does not have it. */
  category: string;
  name: string;
  quantity: number;
  total: number;
  before: number;
};

/**
 * What was sold, the most first, then what is on the menu but nobody bought.
 * Those are worth a look too.
 */
export function rankItems(
  items: ItemTotal[],
  earlier: ItemTotal[],
  menu: Category[],
): RankedItem[] {
  const before = new Map(earlier.map(({ code, quantity }) => [code, quantity]));
  const sold = items.map((item) => ({
    code: item.code,
    category: item.category,
    name: item.name,
    quantity: item.quantity,
    total: item.total,
    before: before.get(item.code) ?? 0,
  }));

  const seen = new Set(sold.map(({ code }) => code));
  const unsold = menu.flatMap((category) =>
    category.products
      .filter(({ active }) => active)
      .flatMap((product) =>
        product.variants
          // Without a price, it cannot be sold yet.
          .filter(({ code, price }) => price > 0 && !seen.has(code))
          .map((variant) => ({
            code: variant.code,
            category: category.name,
            name: itemName(product.name, variant.name),
            quantity: 0,
            total: 0,
            before: before.get(variant.code) ?? 0,
          })),
      ),
  );
  return [...sold, ...unsold];
}
