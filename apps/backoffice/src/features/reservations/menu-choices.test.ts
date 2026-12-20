import { expect, test } from "vitest";
import { joinMenu, splitMenu } from "./menu-choices.ts";

test("finds back what was chosen, also when names have a comma", () => {
  const names = ["Latte, Dingin", "Roti bakar, Keju"];
  expect(joinMenu(names)).toBe("Latte, Dingin + Roti bakar, Keju");
  expect(splitMenu(joinMenu(names))).toEqual(names);
  expect(splitMenu("")).toEqual([]);
});
