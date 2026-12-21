import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readXlsx, UnreadableFile, writeXlsx } from "./xlsx.ts";

describe("xlsx", () => {
  it("reads back what it wrote", () => {
    const bytes = writeXlsx([
      { name: "Petunjuk", rows: [["Isi di sheet Data"]] },
      {
        name: "Data & lain",
        header: true,
        columns: [
          { width: 10, style: "text" },
          { width: 10, style: "money" },
        ],
        rows: [
          ["Nama", "Harga"],
          ['Kopi <susu> & "gula"', 25000],
          ["=1+1", null, true],
          [],
          ["  spasi  ", 0],
          ["baris\nbaru\u0007"],
        ],
      },
    ]);

    const sheets = readXlsx(bytes);
    expect([...sheets.keys()]).toEqual(["Petunjuk", "Data & lain"]);
    expect(sheets.get("Data & lain")).toEqual([
      ["Nama", "Harga"],
      ['Kopi <susu> & "gula"', 25000],
      ["=1+1", null, true],
      [],
      ["  spasi  ", 0],
      ["baris\nbaru"],
    ]);
  });

  it("never writes a formula", () => {
    const bytes = writeXlsx([{ name: "A", rows: [["=HYPERLINK(1)"]] }]);
    const text = new TextDecoder().decode(bytes);
    expect(text).not.toContain("<f>");
  });

  it("reads files saved by Excel, with shared strings", () => {
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    const rel =
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const bytes = zipSync({
      "xl/workbook.xml": strToU8(
        `${xml}<x:workbook xmlns:x="${main}" xmlns:r="${rel}"><x:sheets><x:sheet name="Menu" sheetId="7" r:id="rId3"/></x:sheets></x:workbook>`,
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId3" Type="${rel}/worksheet" Target="/xl/worksheets/menu.xml"/><Relationship Id="rId9" Type="${rel}/sharedStrings" Target="strings.xml"/></Relationships>`,
      ),
      "xl/strings.xml": strToU8(
        `${xml}<sst xmlns="${main}"><si><t>Kopi</t></si><si><r><t>Es </t></r><r><t>teh</t></r><rPh><t>x</t></rPh></si></sst>`,
      ),
      "xl/worksheets/menu.xml": strToU8(
        `${xml}<worksheet xmlns="${main}"><sheetData><row r="2"><c r="B2" t="s"><v>1</v></c><c r="D2" t="s"><v>0</v></c></row><row r="3" customFormat="1"/><row r="4"><c r="A4" t="str"><v>teks</v></c><c t="b"><v>0</v></c><c><v>12.5</v></c><c t="e"><v>#N/A</v></c></row></sheetData></worksheet>`,
      ),
    });

    expect(readXlsx(bytes).get("Menu")).toEqual([
      [],
      [null, "Es teh", null, "Kopi"],
      [],
      ["teks", false, 12.5, null],
    ]);
  });

  it("refuses what is not a spreadsheet", () => {
    expect(() => readXlsx(strToU8("Kode,Harga"))).toThrow(UnreadableFile);
    expect(() => readXlsx(zipSync({ "a.txt": strToU8("a") }))).toThrow(
      UnreadableFile,
    );
    const broken = zipSync({
      "xl/workbook.xml": strToU8("<workbook"),
      "xl/_rels/workbook.xml.rels": strToU8("<Relationships/>"),
    });
    expect(() => readXlsx(broken)).toThrow(UnreadableFile);
  });
});
