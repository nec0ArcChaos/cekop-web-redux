import { expect, test } from "vitest";
import { toCsv } from "./csv.ts";

test("writes a table that spreadsheets read as it is", () => {
  const text = toCsv([
    ["Menu", "Terjual"],
    ['Kopi "spesial", panas', 2],
    ["=HYPERLINK(1)", 3],
    ["-", 0],
  ]);
  expect(text).toBe(
    '\uFEFFMenu,Terjual\r\n"Kopi ""spesial"", panas",2\r\n\'=HYPERLINK(1),3\r\n\'-,0\r\n',
  );
});
