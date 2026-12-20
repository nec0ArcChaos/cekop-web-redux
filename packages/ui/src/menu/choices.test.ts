import { expect, test } from "vitest";
import { matches } from "./choices.ts";

test.each([
  ["", true],
  ["LATTE", true],
  ["dingin lat", true],
  [" kopi ", true],
  ["latte panas", false],
])("a search for %j", (search, found) => {
  expect(matches("Kopi Latte, Dingin", search)).toBe(found);
});
