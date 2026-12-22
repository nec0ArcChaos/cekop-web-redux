import type { Category } from "@cerita-kopi/api";
import { itemName } from "./item-name.ts";

/** Something on the menu, with a variant if there is more than one. */
export type MenuChoice = {
  id: number;
  /** Never changes, such as M-0012. */
  code: string;
  name: string;
  price: number;
  soldOut: boolean;
};

/** What the café sells, by category. */
export function listChoices(menu: Category[]) {
  return menu.map(({ name, products }) => ({
    name,
    choices: products
      .filter(({ active }) => active)
      .flatMap((product) =>
        product.variants.map(
          ({ id, code, name, price, soldOut }): MenuChoice => ({
            id,
            code,
            name: itemName(product.name, name),
            price,
            soldOut,
          }),
        ),
      ),
  }));
}

/** Leaves out what does not match, and categories in which nothing does. */
export const searchMenu = <Choice extends { name: string }>(
  menu: { name: string; choices: Choice[] }[],
  search: string,
) =>
  menu
    .map(({ name, choices }) => ({
      name,
      choices: choices.filter((choice) =>
        matches(`${name} ${choice.name}`, search),
      ),
    }))
    .filter(({ choices }) => choices.length > 0);

/** Whether every word of the search is in the text, in any order. */
export function matches(text: string, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/);
  return words.every((word) => text.toLowerCase().includes(word));
}
