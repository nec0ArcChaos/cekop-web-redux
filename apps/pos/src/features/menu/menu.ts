import { itemName } from "@cerita-kopi/ui/menu/item-name.ts";
import { queryOptions } from "@tanstack/react-query";
import { inOneStep, readState, withStorage } from "../storage/storage.ts";

/** One row of the menu file of the back office. */
export type MenuItem = {
  /** Made by the back office, such as M-0012. Sales are counted by it. */
  code: string;
  category: string;
  product: string;
  /** Empty if the product has only one. */
  variant: string;
  /** 0 until the back office sets it. */
  price: number;
};

export type Menu = {
  items: MenuItem[];
  file: string;
  importedAt: Date;
  importedBy: string;
};

/** Something to tap on the till. */
export type MenuChoice = {
  code: string;
  name: string;
  price: number;
  soldOut: boolean;
};

/** The choices of one category. */
export type ChoiceGroup = { name: string; choices: MenuChoice[] };

export const menuQuery = queryOptions({
  queryKey: ["menu"],
  queryFn: async () => (await readState("menu")) ?? null,
});

export const soldOutQuery = queryOptions({
  queryKey: ["sold-out"],
  queryFn: async () => (await readState("soldOut")) ?? [],
});

/** By category, in the order of the file. */
export function listChoices(
  items: MenuItem[],
  soldOut: string[],
): ChoiceGroup[] {
  const categories = new Map<string, MenuChoice[]>();
  for (const { code, category, product, variant, price } of items) {
    const choices = categories.get(category) ?? [];
    choices.push({
      code,
      name: itemName(product, variant),
      price,
      soldOut: soldOut.includes(code),
    });
    categories.set(category, choices);
  }
  return [...categories].map(([name, choices]) => ({ name, choices }));
}

/** What has run out stays so, as long as the new menu still has it. */
export const saveMenu = (menu: Menu) =>
  withStorage((storage) =>
    inOneStep(storage, ["state"], async (step) => {
      const codes = new Set(menu.items.map(({ code }) => code));
      const soldOut = ((await step.objectStore("state").get("soldOut")) ??
        []) as string[];
      await step.objectStore("state").put(menu, "menu");
      await step.objectStore("state").put(
        soldOut.filter((code) => codes.has(code)),
        "soldOut",
      );
    }),
  );

/** It stays so until someone says that there is more again. */
export const setSoldOut = (code: string, soldOut: boolean) =>
  withStorage((storage) =>
    inOneStep(storage, ["state"], async (step) => {
      const known = ((await step.objectStore("state").get("soldOut")) ??
        []) as string[];
      const others = known.filter((one) => one !== code);
      await step
        .objectStore("state")
        .put(soldOut ? [...others, code] : others, "soldOut");
    }),
  );
