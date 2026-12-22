import { describe, expect, it } from "vitest";
import { readFile, writeBook } from "./format.ts";
import {
  salesBook,
  signedText,
  soldFormat,
  summaryFormat,
  type SignedSales,
} from "./sales.ts";
import { readXlsx } from "./xlsx.ts";

const sales: SignedSales = {
  day: "2026-12-21",
  orders: 3,
  total: 64_500,
  discount: 5_000,
  cash: 40_000,
  qris: 24_500,
  cancelled: 1,
  cancelledTotal: 12_500,
  opening: 100_000,
  key: "1A2B-3C4D-5E6F-7A8B",
  items: [
    { code: "M-0021", price: 12_500, quantity: 1 },
    { code: "M-0011", price: 22_000, quantity: 1 },
    { code: "M-0011", price: 20_000, quantity: 1 },
    { code: "M-0021", price: 12_500, quantity: 1 },
  ],
};

describe("sales files", () => {
  it("has a sheet for the day and one for what was sold", () => {
    const bytes = writeBook(salesBook, [
      {
        format: summaryFormat,
        rows: [{ day: "2026-12-21", total: 64_500, signature: "abc=" }],
      },
      {
        format: soldFormat,
        rows: [
          { code: "M-0011", name: "Latte, Panas", price: 20_000, quantity: 1 },
        ],
      },
    ]);

    const sheets = readXlsx(bytes);
    expect([...sheets.keys()]).toEqual(["Petunjuk", "Ringkasan", "Terjual"]);
    const instructions = sheets.get("Petunjuk")?.flat().join(" ");
    expect(instructions).toContain('Sheet "Ringkasan"');
    expect(instructions).toContain('Sheet "Terjual"');

    expect(readFile(summaryFormat, bytes).rows).toEqual([
      { line: 2, day: "2026-12-21", total: 64_500, signature: "abc=" },
    ]);
    expect(readFile(soldFormat, bytes).rows).toEqual([
      {
        line: 2,
        code: "M-0011",
        name: "Latte, Panas",
        price: 20_000,
        quantity: 1,
      },
    ]);
  });

  it("signs a text that does not depend on the order of the rows", () => {
    expect(signedText(sales)).toBe(
      [
        "cerita-kopi penjualan 1",
        "tanggal 2026-12-21",
        "pesanan 3",
        "total 64500",
        "diskon 5000",
        "tunai 40000",
        "qris 24500",
        "dibatalkan 1",
        "total-dibatalkan 12500",
        "uang-awal 100000",
        "uang-tutup -",
        "kunci 1A2B-3C4D-5E6F-7A8B",
        "menu M-0011 1 20000",
        "menu M-0011 1 22000",
        "menu M-0021 2 12500",
      ].join("\n"),
    );
    const shuffled = { ...sales, items: [...sales.items].reverse() };
    expect(signedText(shuffled)).toBe(signedText(sales));
  });
});
