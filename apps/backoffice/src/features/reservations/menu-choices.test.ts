import { expect, test } from "vitest";
import { joinMenu, matches, splitMenu } from "./menu-choices.ts";

test("finds back what was chosen, also when names have a comma", () => {
  const names = ["Latte, Dingin", "Roti bakar, Keju"];
  expect(joinMenu(names)).toBe("Latte, Dingin + Roti bakar, Keju");
  expect(splitMenu(joinMenu(names))).toEqual(names);
  expect(splitMenu("")).toEqual([]);
});

test.each([
  ["", true],
  ["LATTE", true],
  ["dingin lat", true],
  [" kopi ", true],
  ["latte panas", false],
])("a search for %j", (search, found) => {
  expect(matches("Kopi Latte, Dingin", search)).toBe(found);
});
