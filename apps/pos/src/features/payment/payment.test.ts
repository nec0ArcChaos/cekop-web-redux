import { expect, test } from "vitest";
import { likelyAmounts } from "./payment.ts";

test.each([
  [52_500, [60_000, 100_000]],
  [20_000, [50_000, 100_000]],
  [100_000, []],
  [134_000, [140_000, 150_000, 200_000]],
])("for %i, people hand over %j", (total, amounts) => {
  expect(likelyAmounts(total)).toEqual(amounts);
});
