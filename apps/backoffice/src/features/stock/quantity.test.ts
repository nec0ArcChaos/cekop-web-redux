import { expect, test } from "vitest";
import { formatQuantity, readQuantity } from "./quantity.ts";

test("reads amounts as people write them", () => {
  expect(readQuantity("12")).toBe(12);
  expect(readQuantity(" 12,5 ")).toBe(12.5);
  expect(readQuantity("12.5")).toBe(12.5);
  expect(readQuantity("0,125")).toBe(0.125);
  expect(readQuantity("1.000")).toBe(1000);
  expect(readQuantity("1 000")).toBe(1000);
  expect(readQuantity("12.000.000")).toBe(12_000_000);
  expect(readQuantity("1.000,5")).toBe(1000.5);
  expect(readQuantity("1234.5")).toBe(1234.5);
});

test("refuses what is not an amount", () => {
  for (const text of [
    "",
    "abc",
    "-1",
    "1,2,3",
    "1.2.3",
    "1.5,2",
    "Rp 5",
    "1e3",
  ]) {
    expect(readQuantity(text), text).toBeNaN();
  }
});

test("writes amounts the Indonesian way", () => {
  expect(formatQuantity(1000.5, "ml")).toBe("1.000,5 ml");
  expect(formatQuantity(18, "g")).toBe("18 gram");
  expect(formatQuantity(1 / 3)).toBe("0,333");
  // What it writes can be read again.
  expect(readQuantity(formatQuantity(1250.25))).toBe(1250.25);
});
