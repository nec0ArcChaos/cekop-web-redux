import { strToU8, unzipSync, zipSync } from "fflate";

/**
 * A .xlsx file is a zip of XML files. This writes and reads only what the
 * formats of this package need: text, whole numbers, column widths and a bold
 * header. Excel, LibreOffice and Google Sheets all open it.
 */

export type Cell = string | number | boolean | null;

export type Style = "plain" | "text" | "money";

export type SheetColumn = { width: number; style: Style };

export type Sheet = {
  name: string;
  rows: Cell[][];
  columns?: SheetColumn[];
  /** Keeps the first row in sight and bold. */
  header?: boolean;
};

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONSHIPS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006/relationships";
const TYPES = "http://schemas.openxmlformats.org/package/2006/content-types";
const OFFICE = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// The places in styles.xml below.
const styleIds: Record<Style | "bold", number> = {
  plain: 0,
  bold: 1,
  text: 2,
  money: 3,
};

const styles = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`;

export function writeXlsx(sheets: Sheet[]): Uint8Array {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(contentTypes(sheets.length)),
    "_rels/.rels": strToU8(
      `${XML}<Relationships xmlns="${PACKAGE}"><Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(workbook(sheets)),
    "xl/_rels/workbook.xml.rels": strToU8(workbookRelationships(sheets.length)),
    "xl/styles.xml": strToU8(styles),
  };
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(worksheet(sheet));
  });
  return zipSync(files, { level: 6 });
}

function contentTypes(count: number): string {
  const sheets = Array.from(
    { length: count },
    (_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${OFFICE}.worksheet+xml"/>`,
  ).join("");
  return `${XML}<Types xmlns="${TYPES}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${OFFICE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${OFFICE}.styles+xml"/>${sheets}</Types>`;
}

function workbook(sheets: Sheet[]): string {
  const list = sheets
    .map(
      ({ name }, i) =>
        `<sheet name="${escape(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join("");
  return `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><sheets>${list}</sheets></workbook>`;
}

function workbookRelationships(count: number): string {
  const sheets = Array.from(
    { length: count },
    (_, i) =>
      `<Relationship Id="rId${i + 1}" Type="${RELATIONSHIPS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
  ).join("");
  return `${XML}<Relationships xmlns="${PACKAGE}">${sheets}<Relationship Id="rId${count + 1}" Type="${RELATIONSHIPS}/styles" Target="styles.xml"/></Relationships>`;
}

function worksheet({ rows, columns = [], header }: Sheet): string {
  const frozen = header
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : "";
  const widths = columns.length
    ? `<cols>${columns
        .map(
          ({ width, style }, i) =>
            `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1" style="${styleIds[style]}"/>`,
        )
        .join("")}</cols>`
    : "";
  const data = rows
    .map((row, r) => {
      const cells = row
        .map((value, c) => {
          const style =
            header && r === 0 ? "bold" : (columns[c]?.style ?? "plain");
          return cell(value, `${columnName(c)}${r + 1}`, styleIds[style]);
        })
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  return `${XML}<worksheet xmlns="${MAIN}">${frozen}${widths}<sheetData>${data}</sheetData></worksheet>`;
}

function cell(value: Cell, place: string, style: number): string {
  const s = style ? ` s="${style}"` : "";
  if (value === null || value === "") return "";
  if (typeof value === "number")
    return `<c r="${place}"${s}><v>${value}</v></c>`;
  if (typeof value === "boolean")
    return `<c r="${place}"${s} t="b"><v>${value ? 1 : 0}</v></c>`;
  // Text in a cell of its own is never read as a formula.
  return `<c r="${place}"${s} t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`;
}

/** 0 is A, 26 is AA. */
function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

// XML cannot hold most control characters at all.
const fitsXml = (char: string) =>
  char >= " " || char === "\t" || char === "\n" || char === "\r";

function escape(text: string): string {
  return [...text]
    .filter(fitsXml)
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** More than this unpacked is not a spreadsheet that someone made by hand. */
const MOST_UNPACKED = 30 * 1024 * 1024;

export class UnreadableFile extends Error {}

/** Every sheet by name, as rows of cells. Empty cells are null. */
export function readXlsx(bytes: Uint8Array): Map<string, Cell[][]> {
  let files: Record<string, Uint8Array>;
  try {
    let unpacked = 0;
    files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        unpacked += originalSize;
        if (unpacked > MOST_UNPACKED) throw new UnreadableFile("too big");
        return name.endsWith(".xml") || name.endsWith(".rels");
      },
    });
  } catch (cause) {
    throw new UnreadableFile("not a zip", { cause });
  }
  const read = (path: string) => {
    const file = files[path];
    return file && parse(new TextDecoder().decode(file));
  };

  const book = read("xl/workbook.xml");
  const links = read("xl/_rels/workbook.xml.rels");
  if (!book || !links) throw new UnreadableFile("not a workbook");

  const targets = new Map<string, string>();
  let sharedPath = "xl/sharedStrings.xml";
  for (const link of elements(links, "Relationship")) {
    const path = pathOf(link.getAttribute("Target") ?? "");
    targets.set(link.getAttribute("Id") ?? "", path);
    if (link.getAttribute("Type")?.endsWith("/sharedStrings"))
      sharedPath = path;
  }
  const shared = sharedStrings(read(sharedPath));

  const sheets = new Map<string, Cell[][]>();
  for (const sheet of elements(book, "sheet")) {
    const id = [...sheet.attributes].find(
      (attribute) => attribute.localName === "id" && attribute.prefix,
    )?.value;
    const document = read(targets.get(id ?? "") ?? "");
    if (document)
      sheets.set(sheet.getAttribute("name") ?? "", rowsOf(document, shared));
  }
  return sheets;
}

function parse(text: string): Document {
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.getElementsByTagName("parsererror").length)
    throw new UnreadableFile("broken XML");
  return document;
}

const elements = (parent: Document | Element, name: string) => [
  ...parent.getElementsByTagNameNS("*", name),
];

/** Targets are relative to xl/, or start at the root of the zip. */
const pathOf = (target: string) =>
  target.startsWith("/") ? target.slice(1) : `xl/${target}`;

function sharedStrings(document: Document | undefined): string[] {
  if (!document) return [];
  return elements(document, "si").map((item) =>
    elements(item, "t")
      // How to pronounce it, for Japanese.
      .filter((text) => text.parentElement?.localName !== "rPh")
      .map((text) => text.textContent)
      .join(""),
  );
}

function rowsOf(document: Document, shared: string[]): Cell[][] {
  const rows: Cell[][] = [];
  let r = -1;
  for (const row of elements(document, "row")) {
    r = Number(row.getAttribute("r") ?? r + 2) - 1;
    // Some programs list empty rows that only have a format.
    if (!elements(row, "c").length) continue;
    const cells: Cell[] = [];
    let c = -1;
    for (const element of elements(row, "c")) {
      const place = element.getAttribute("r");
      c = place ? columnIndex(place) : c + 1;
      cells[c] = valueOf(element, shared);
    }
    rows[r] = Array.from(cells, (value) => value ?? null);
  }
  return Array.from(rows, (row) => row ?? []);
}

function columnIndex(place: string): number {
  let index = 0;
  for (const letter of place.replace(/\d+$/, ""))
    index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

function valueOf(element: Element, shared: string[]): Cell {
  const type = element.getAttribute("t");
  const value = elements(element, "v")[0]?.textContent ?? null;
  switch (type) {
    case "s":
      return shared[Number(value)] ?? null;
    case "inlineStr":
      return elements(element, "t")
        .map((text) => text.textContent)
        .join("");
    case "str":
    case "d":
      return value;
    case "b":
      return value === "1";
    case "e":
      return null;
    default:
      return value === null || value === "" ? null : Number(value);
  }
}
