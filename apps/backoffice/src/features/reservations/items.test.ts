import { expect, test } from "vitest";
import { joinCodes, menuOf, splitCodes, totalOf } from "./items.ts";

const items = [
  { code: "M-0001", name: "Latte, Dingin", price: 22000 },
  { code: "M-0007", name: "Roti bakar, Keju", price: 18000 },
];

test("says what was chosen and what it costs", () => {
  expect(menuOf(items)).toBe("Latte, Dingin + Roti bakar, Keju");
  expect(totalOf(items)).toBe(40000);
  expect(menuOf([])).toBe("");
  expect(totalOf([])).toBe(0);
});

test("keeps the codes in one field", () => {
  expect(splitCodes(joinCodes(items))).toEqual(["M-0001", "M-0007"]);
  expect(splitCodes("")).toEqual([]);
});
