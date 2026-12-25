import { expect, test } from "vitest";
import {
  addItem,
  calculate,
  changeQuantity,
  emptyOrder,
  setQuantity,
  withLatestPrices,
  type Discount,
} from "./order.ts";

const latte = { code: "M-0001", name: "Latte", price: 20_000, soldOut: false };
const tubruk = {
  code: "M-0002",
  name: "Tubruk",
  price: 12_500,
  soldOut: false,
};

test("adds and takes off items", () => {
  let items = addItem(addItem(addItem([], latte), tubruk), latte);
  expect(items.map(({ name, quantity }) => [name, quantity])).toEqual([
    ["Latte", 2],
    ["Tubruk", 1],
  ]);
  items = changeQuantity(changeQuantity(items, "M-0002", -1), "M-0001", -1);
  expect(items).toEqual([
    { code: "M-0001", name: "Latte", price: 20_000, quantity: 1 },
  ]);
});

test("sets how many, up to 999", () => {
  const items = addItem(addItem([], latte), tubruk);
  const quantities = (code: string, quantity: number) =>
    setQuantity(items, code, quantity).map(({ quantity }) => quantity);
  expect(quantities("M-0001", 12)).toEqual([12, 1]);
  expect(quantities("M-0002", 1_500)).toEqual([1, 999]);
  expect(quantities("M-0001", 0)).toEqual([1]);
});

test.each<[number, Discount, number]>([
  [50_000, { kind: "percent", value: 10 }, 5_000],
  [12_500, { kind: "percent", value: 15 }, 1_900],
  [20_000, { kind: "percent", value: 1 }, 200],
  [12_350, { kind: "percent", value: 100 }, 12_350],
  [50_000, { kind: "amount", value: 7_500 }, 7_500],
  [5_000, { kind: "amount", value: 7_500 }, 5_000],
])("of %i, %o is %i", (price, discount, off) => {
  const items = [{ code: "M-0001", name: "Latte", price, quantity: 1 }];
  expect(calculate({ ...emptyOrder, items, discount })).toEqual({
    subtotal: price,
    discount: off,
    total: price - off,
  });
});

test("uses the latest prices, also after an item left the menu", () => {
  const items = addItem(addItem([], latte), tubruk);
  const menu = [{ ...latte, price: 23_000 }];
  expect(withLatestPrices(items, menu).map(({ price }) => price)).toEqual([
    23_000, 12_500,
  ]);
});
