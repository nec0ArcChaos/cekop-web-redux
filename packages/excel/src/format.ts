import {
  readXlsx,
  UnreadableFile,
  writeXlsx,
  type Cell,
  type Sheet,
  type Style,
} from "./xlsx.ts";

/** What a column holds. Each kind is read in its own way, see `readValue`. */
export type Kind = "text" | "money" | "count" | "date" | "yesNo";

export type Column<Key extends string> = {
  key: Key;
  header: string;
  kind: Kind;
  required?: boolean;
  width: number;
  /** Explains it on the sheet Petunjuk. */
  note: string;
};

/**
 * The layout of one kind of file. Exporting, the empty template and importing
 * all use it, so they always match.
 */
export type Format<Key extends string> = {
  /** Also the name of the sheet with the data. */
  title: string;
  /** For the name of the file, such as "menu". */
  file: string;
  /** Paragraphs at the top of the sheet Petunjuk. */
  about: string[];
  columns: Column<Key>[];
};

export type Value = string | number | boolean;

/** Empty cells are left out. */
export type Row<Key extends string> = Partial<Record<Key, Value>>;

/** A row that was read, with its number in the spreadsheet. */
export type ReadRow<Key extends string> = Row<Key> & { line: number };

export const INSTRUCTIONS = "Petunjuk";

const styleOf: Record<Kind, Style> = {
  text: "text",
  money: "money",
  count: "plain",
  date: "text",
  yesNo: "plain",
};

const kindNotes: Record<Kind, string> = {
  text: "Teks.",
  money: "Angka dalam rupiah, tanpa Rp. Titik pemisah ribuan boleh.",
  count: "Angka bulat.",
  date: "Tanggal, misalnya 2026-12-20 atau 20/12/2026.",
  yesNo: "Ya atau Tidak.",
};

/** A file with the sheet Petunjuk first and the data after it. */
export const writeFile = <Key extends string>(
  format: Format<Key>,
  rows: Row<Key>[],
): Uint8Array => writeBook(format, [{ format, rows }]);

/** What a file with several sheets of data is about. */
export type Book = Pick<Format<string>, "title" | "file" | "about">;

/** One sheet of data, and what goes in it. */
export type Part = { format: Format<string>; rows: Row<string>[] };

/** Like `writeFile`, with a sheet for each part. */
export function writeBook(book: Book, parts: Part[]): Uint8Array {
  const several = parts.length > 1;
  const instructions: Sheet = {
    name: INSTRUCTIONS,
    columns: [
      { width: 18, style: "plain" },
      { width: 10, style: "plain" },
      { width: 90, style: "plain" },
    ],
    rows: [
      [`Petunjuk: ${book.title}`],
      ...book.about.map((paragraph) => [paragraph]),
      ...parts.flatMap(({ format: { title, about, columns } }) => [
        ...(several
          ? [[], [`Sheet "${title}"`], ...about.map((paragraph) => [paragraph])]
          : []),
        [
          `Isi datanya di sheet "${title}". Baris pertama di sana adalah judul kolom, jangan diubah.`,
        ],
        [],
        ["Kolom", "Wajib", "Penjelasan"],
        ...columns.map(({ header, required, kind, note }) => [
          header,
          required ? "Ya" : "Tidak",
          `${note} ${kindNotes[kind]}`,
        ]),
      ]),
    ],
  };
  const data = parts.map(({ format: { title, columns }, rows }): Sheet => ({
    name: title,
    header: true,
    columns: columns.map(({ width, kind }) => ({
      width,
      style: styleOf[kind],
    })),
    rows: [
      columns.map(({ header }) => header),
      ...rows.map((row) =>
        columns.map(({ key, kind }) => cellOf(row[key], kind)),
      ),
    ],
  }));
  return writeXlsx([instructions, ...data]);
}

function cellOf(value: Value | undefined, kind: Kind): Cell {
  if (value === undefined) return null;
  if (kind === "yesNo") return value ? "Ya" : "Tidak";
  return value;
}

/** The empty file that people fill in themselves. */
export const writeTemplate = <Key extends string>(format: Format<Key>) =>
  writeFile(format, []);

export type ReadResult<Key extends string> = {
  rows: ReadRow<Key>[];
  /** What is wrong, one line each, such as "Baris 7, kolom Harga: ...". */
  mistakes: string[];
};

/** More rows than this is not a file of ours. */
const MOST_ROWS = 5_000;

/** Reads a file in a format. Only the rows without mistakes are returned. */
export function readFile<Key extends string>(
  format: Format<Key>,
  bytes: Uint8Array,
): ReadResult<Key> {
  let sheets: Map<string, Cell[][]>;
  try {
    sheets = readXlsx(bytes);
  } catch (error) {
    if (!(error instanceof UnreadableFile)) throw error;
    return failed(
      "File ini tidak bisa dibaca. Pilih file Excel (.xlsx), atau simpan ulang filenya sebagai .xlsx.",
    );
  }

  const name = [...sheets.keys()].find(
    (one) => normal(one) === normal(format.title),
  );
  if (name === undefined) {
    return failed(
      `Sheet "${format.title}" tidak ada di file ini. Pakai file dari tombol Unduh format.`,
    );
  }
  const table = sheets.get(name) ?? [];
  const top = table.findIndex((row) => row.some(isFilled));
  if (top < 0) return { rows: [], mistakes: [] };

  const places = new Map<Key, number>();
  const headers = table[top].map((cell) => normal(String(cell ?? "")));
  const mistakes: string[] = [];
  for (const { key, header, required } of format.columns) {
    const place = headers.indexOf(normal(header));
    if (place >= 0) places.set(key, place);
    else if (required) mistakes.push(`Kolom "${header}" tidak ada.`);
  }
  if (mistakes.length) return { rows: [], mistakes };
  if (table.length - top > MOST_ROWS)
    return failed(`File ini lebih dari ${MOST_ROWS} baris.`);

  const rows: ReadRow<Key>[] = [];
  for (let r = top + 1; r < table.length; r++) {
    const cells = table[r];
    if (!cells.some(isFilled)) continue;
    const line = r + 1;
    const row = { line } as ReadRow<Key>;
    let fine = true;
    for (const { key, header, kind, required } of format.columns) {
      const place = places.get(key);
      const cell = place === undefined ? null : (cells[place] ?? null);
      const read = readValue(cell, kind);
      const problem =
        "mistake" in read
          ? read.mistake
          : read.value === undefined && required
            ? "Wajib diisi."
            : undefined;
      if (problem) {
        mistakes.push(`Baris ${line}, kolom ${header}: ${problem}`);
        fine = false;
      } else if ("value" in read && read.value !== undefined) {
        row[key] = read.value as ReadRow<Key>[Key];
      }
    }
    if (fine) rows.push(row);
  }
  return { rows, mistakes };
}

const failed = (mistake: string) => ({ rows: [], mistakes: [mistake] });

const normal = (text: string) => text.trim().toLowerCase();

const isFilled = (cell: Cell) => cell !== null && String(cell).trim() !== "";

type Read = { value: Value | undefined } | { mistake: string };

export function readValue(cell: Cell, kind: Kind): Read {
  if (!isFilled(cell)) return { value: undefined };
  switch (kind) {
    case "text":
      return { value: String(cell).trim() };
    case "money":
    case "count":
      return readWhole(cell);
    case "date":
      return readDate(cell);
    case "yesNo":
      return readYesNo(cell);
  }
}

function readWhole(cell: Cell): Read {
  if (typeof cell === "number")
    return Number.isSafeInteger(cell) && cell >= 0
      ? { value: cell }
      : { mistake: "Isi dengan angka bulat, tidak boleh minus." };
  const text = String(cell)
    .trim()
    .replace(/^rp\.?/i, "")
    .replaceAll(" ", "");
  // 25.000 and 25,000 both mean twenty-five thousand, never twenty-five.
  if (/^\d{1,3}([.,]\d{3})+$/.test(text) || /^\d+$/.test(text)) {
    const value = Number(text.replaceAll(/[.,]/g, ""));
    if (Number.isSafeInteger(value)) return { value };
  }
  return { mistake: "Isi dengan angka, misalnya 25000." };
}

const DAY = 86_400_000;
// Excel counts days from here.
const EXCEL_START = Date.UTC(1899, 11, 30);

function readDate(cell: Cell): Read {
  if (typeof cell === "number" && Number.isInteger(cell) && cell > 0)
    return { value: isoDate(EXCEL_START + cell * DAY) };
  const text = String(cell).trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  const parts = iso
    ? [iso[1], iso[2], iso[3]]
    : local
      ? [local[3], local[2], local[1]]
      : undefined;
  if (parts) {
    const [year, month, day] = parts;
    const moment = Date.UTC(Number(year), Number(month) - 1, Number(day));
    const date = isoDate(moment);
    // Not something like 31 February.
    if (date === `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`)
      return { value: date };
  }
  return { mistake: "Isi tanggal seperti 2026-12-20 atau 20/12/2026." };
}

const isoDate = (moment: number) =>
  new Date(moment).toISOString().slice(0, "2026-12-20".length);

function readYesNo(cell: Cell): Read {
  if (typeof cell === "boolean") return { value: cell };
  const text = normal(String(cell));
  if (["ya", "y", "yes", "1", "true"].includes(text)) return { value: true };
  if (["tidak", "t", "no", "0", "false"].includes(text))
    return { value: false };
  return { mistake: "Isi Ya atau Tidak." };
}

/** The media type of an Excel file. */
export const xlsxType =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Saves a file on the user's device. */
export function download(name: string, bytes: Uint8Array) {
  const blob = new Blob([bytes as BlobPart], { type: xlsxType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers are still reading it right after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
