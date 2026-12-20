import type { Category } from "@cerita-kopi/api";
import { itemName } from "../sales/item-name.ts";

/** Something on the menu, with a variant if there is more than one. */
export type MenuChoice = {
  id: number;
  name: string;
  price: number;
  soldOut: boolean;
};

// A reservation keeps the names as text, so it still says what was chosen when
// the menu changes later. The names themselves can have a comma.
const separator = " + ";

export const joinMenu = (names: string[]) => names.join(separator);

export const splitMenu = (menu: string) =>
  menu.split(separator).filter((name) => name !== "");

/** What the café sells, by category. */
export function listChoices(menu: Category[]) {
  return menu.map(({ name, products }) => ({
    name,
    choices: products
      .filter(({ active }) => active)
      .flatMap((product) =>
        product.variants.map(({ id, name, price, soldOut }): MenuChoice => ({
          id,
          name: itemName(product.name, name),
          price,
          soldOut,
        })),
      ),
  }));
}

/** Whether every word of the search is in the text, in any order. */
export function matches(text: string, search: string): boolean {
  const words = search.toLowerCase().split(/\s+/);
  return words.every((word) => text.toLowerCase().includes(word));
}
