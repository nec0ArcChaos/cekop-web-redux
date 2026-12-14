import { expect, test } from "vitest";
import { readRupiah } from "./form-values.ts";

test.each([
  ["25000", 25_000],
  ["25.000", 25_000],
  ["25,000", 25_000],
  ["Rp 25.000,-", 25_000],
  ["Rp 25.000,00 ", 25_000],
  ["1.250.000", 1_250_000],
])("reads %s", (text, amount) => {
  expect(readRupiah(text)).toBe(amount);
});
