import { describe, expect, it } from "vitest";
import { readFile, readValue, writeFile, writeTemplate } from "./format.ts";
import { menuFormat } from "./menu.ts";
import { readXlsx, writeXlsx, type Cell } from "./xlsx.ts";

const header = ["Kode", "Kategori", "Produk", "Varian", "Harga", "Dijual"];

/** A file as someone might fill it in by hand. */
const handMade = (rows: Cell[][], sheet = "Menu") =>
  writeXlsx([{ name: sheet, rows }]);

describe("formats", () => {
  it("puts the instructions first and reads its own file back", () => {
    const rows = [
      {
        code: "M-0001",
        category: "Kopi",
        product: "Kopi Susu",
        variant: "Dingin",
        price: 25000,
        active: true,
      },
      { category: "Makanan", product: "Roti", price: 0, active: false },
    ];
    const bytes = writeFile(menuFormat, rows);

    const sheets = readXlsx(bytes);
    expect([...sheets.keys()]).toEqual(["Petunjuk", "Menu"]);
    const instructions = sheets.get("Petunjuk")?.flat().join(" ");
    expect(instructions).toContain("Kode");
    expect(instructions).toContain("Ya atau Tidak.");
    expect(sheets.get("Menu")?.[0]).toEqual(header);

    expect(readFile(menuFormat, bytes)).toEqual({
      rows: [
        { line: 2, ...rows[0] },
        { line: 3, ...rows[1] },
      ],
      mistakes: [],
    });
  });

  it("has an empty template", () => {
    const sheets = readXlsx(writeTemplate(menuFormat));
    expect(sheets.get("Menu")).toEqual([header]);
    expect(readFile(menuFormat, writeTemplate(menuFormat))).toEqual({
      rows: [],
      mistakes: [],
    });
  });

  it("forgives how people type", () => {
    const bytes = handMade(
      [
        [],
        ["catatan saya"],
        [" produk", "KATEGORI", "harga", "dijual"],
        ["Kopi Susu", "Kopi", "Rp 25.000", "ya"],
        [null, null, null, null],
        ["Teh", "Minuman", "8,000", "Tidak"],
      ],
      " menu ",
    );
    // The first row with something in it is the header.
    expect(readFile(menuFormat, bytes)).toEqual({
      rows: [],
      mistakes: [
        'Kolom "Kategori" tidak ada.',
        'Kolom "Produk" tidak ada.',
        'Kolom "Harga" tidak ada.',
        'Kolom "Dijual" tidak ada.',
      ],
    });

    const fine = handMade(
      [
        [],
        [" produk", "KATEGORI", "harga", "dijual"],
        ["Kopi Susu", "Kopi", "Rp 25.000", "ya"],
        [null, null, null, null],
        ["Teh", "Minuman", "8,000", "Tidak"],
      ],
      " menu ",
    );
    expect(readFile(menuFormat, fine)).toEqual({
      rows: [
        {
          line: 3,
          product: "Kopi Susu",
          category: "Kopi",
          price: 25000,
          active: true,
        },
        {
          line: 5,
          product: "Teh",
          category: "Minuman",
          price: 8000,
          active: false,
        },
      ],
      mistakes: [],
    });
  });

  it("says what is wrong on which line", () => {
    const bytes = handMade([
      header,
      ["M-0001", "Kopi", "Kopi Susu", "", "25.5", "Ya"],
      ["", "", "Teh", "", 8000, "mungkin"],
      ["", "Kopi", "Latte", "", 30000, "Ya"],
    ]);
    expect(readFile(menuFormat, bytes)).toEqual({
      rows: [
        {
          line: 4,
          category: "Kopi",
          product: "Latte",
          price: 30000,
          active: true,
        },
      ],
      mistakes: [
        "Baris 2, kolom Harga: Isi dengan angka, misalnya 25000.",
        "Baris 3, kolom Kategori: Wajib diisi.",
        "Baris 3, kolom Dijual: Isi Ya atau Tidak.",
      ],
    });
  });

  it("refuses files that are not ours", () => {
    expect(readFile(menuFormat, handMade([header], "Sheet1")).mistakes).toEqual(
      [
        'Sheet "Menu" tidak ada di file ini. Pakai file dari tombol Unduh format.',
      ],
    );
    expect(
      readFile(menuFormat, new TextEncoder().encode("Kode;Harga")).mistakes,
    ).toHaveLength(1);
    const many = handMade([
      header,
      ...Array.from({ length: 5001 }, () => ["x"]),
    ]);
    expect(readFile(menuFormat, many).mistakes).toEqual([
      "File ini lebih dari 5000 baris.",
    ]);
  });
});

describe("readValue", () => {
  it.each([
    [25000, { value: 25000 }],
    ["Rp25.000", { value: 25000 }],
    ["1.250.000", { value: 1250000 }],
    ["25.00", { mistake: "Isi dengan angka, misalnya 25000." }],
    [-5, { mistake: "Isi dengan angka bulat, tidak boleh minus." }],
    [0.5, { mistake: "Isi dengan angka bulat, tidak boleh minus." }],
  ])("reads money %j", (cell, read) => {
    expect(readValue(cell, "money")).toEqual(read);
  });

  it.each([
    ["2026-12-20", { value: "2026-12-20" }],
    ["20/12/2026", { value: "2026-12-20" }],
    ["1-2-2027", { value: "2027-02-01" }],
    [46376, { value: "2026-12-20" }],
    [
      "2026-02-30",
      { mistake: "Isi tanggal seperti 2026-12-20 atau 20/12/2026." },
    ],
    ["besok", { mistake: "Isi tanggal seperti 2026-12-20 atau 20/12/2026." }],
  ])("reads the date %j", (cell, read) => {
    expect(readValue(cell, "date")).toEqual(read);
  });

  it("leaves empty cells out", () => {
    expect(readValue("   ", "text")).toEqual({ value: undefined });
    expect(readValue(null, "money")).toEqual({ value: undefined });
    expect(readValue("  Kopi ", "text")).toEqual({ value: "Kopi" });
  });
});
