import type { Category, Product, SoldItem } from "@cerita-kopi/api";
import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";

/** Something on the menu of which someone can fill in how many were sold. */
export type MenuRow = {
  variantId: number;
  name: string;
  /** What one costs, or 0 if it has no price yet. */
  price: number;
};

type MenuRows = {
  categories: { name: string; rows: MenuRow[] }[];
  /** What the café no longer sells. It can have been sold earlier that day. */
  offMenu: MenuRow[];
};

/** What was recorded before keeps the price of that moment. */
export function listMenuRows(menu: Category[], recorded: SoldItem[]): MenuRows {
  const prices = new Map(
    recorded.map(({ variantId, price }) => [variantId, price]),
  );
  const rowsOf = (products: Product[]): MenuRow[] =>
    products.flatMap((product) =>
      product.variants.map(({ id, name, price }) => ({
        variantId: id,
        name: itemName(product.name, name),
        price: prices.get(id) ?? price,
      })),
    );

  const all = menu.flatMap(({ products }) => products);
  const known = new Set(
    all.flatMap(({ variants }) => variants.map(({ id }) => id)),
  );
  const removed = recorded
    .filter(({ variantId }) => !known.has(variantId))
    .map(({ variantId, product, variant, price }) => ({
      variantId,
      name: itemName(product, variant),
      price,
    }));

  return {
    categories: menu
      .map(({ name, products }) => ({
        name,
        rows: rowsOf(products.filter(({ active }) => active)),
      }))
      .filter(({ rows }) => rows.length > 0),
    offMenu: [...rowsOf(all.filter(({ active }) => !active)), ...removed],
  };
}
