import type { Category, ItemTotal } from "@cerita-kopi/api";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";

/** A menu item with how many were sold, then and in the period before. */
export type RankedItem = {
  variantId: number;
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
  const before = new Map(
    earlier.map(({ variantId, quantity }) => [variantId, quantity]),
  );
  const sold = items.map((item) => ({
    variantId: item.variantId,
    category: item.category,
    name: itemName(item.product, item.variant),
    quantity: item.quantity,
    total: item.total,
    before: before.get(item.variantId) ?? 0,
  }));

  const seen = new Set(sold.map(({ variantId }) => variantId));
  const unsold = menu.flatMap((category) =>
    category.products
      .filter(({ active }) => active)
      .flatMap((product) =>
        product.variants
          // Without a price, it cannot be sold yet.
          .filter(({ id, price }) => price > 0 && !seen.has(id))
          .map((variant) => ({
            variantId: variant.id,
            category: category.name,
            name: itemName(product.name, variant.name),
            quantity: 0,
            total: 0,
            before: before.get(variant.id) ?? 0,
          })),
      ),
  );
  return [...sold, ...unsold];
}
