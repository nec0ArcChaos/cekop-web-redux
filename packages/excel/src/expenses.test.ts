import { describe, expect, it } from "vitest";
import { expenseFormat, unitNames, unitOf } from "./expenses.ts";
import { readFile, writeFile } from "./format.ts";
import { readXlsx } from "./xlsx.ts";

describe("expense files", () => {
  it("reads back what was written", () => {
    const bytes = writeFile(expenseFormat, [
      {
        date: "2026-12-20",
        unit: unitNames.cafe,
        category: "Bahan baku",
        description: "Susu 10 liter",
        amount: 180_000,
      },
      {
        date: "2026-12-21",
        unit: unitNames.reservations,
        category: "Gaji",
        amount: 500_000,
      },
    ]);

    expect([...readXlsx(bytes).keys()]).toEqual(["Petunjuk", "Pengeluaran"]);
    expect(readFile(expenseFormat, bytes)).toEqual({
      rows: [
        {
          line: 2,
          date: "2026-12-20",
          unit: "Kafe",
          category: "Bahan baku",
          description: "Susu 10 liter",
          amount: 180_000,
        },
        {
          line: 3,
          date: "2026-12-21",
          unit: "Reservasi",
          category: "Gaji",
          amount: 500_000,
        },
      ],
      mistakes: [],
    });
  });

  it("knows the units however they are written", () => {
    expect(unitOf(" kafe ")).toBe("cafe");
    expect(unitOf("Café")).toBe("cafe");
    expect(unitOf("RESERVASI")).toBe("reservations");
    expect(unitOf("Dapur")).toBeUndefined();
  });
});
