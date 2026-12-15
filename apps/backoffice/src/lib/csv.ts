type Cell = string | number;

/**
 * A table for Excel and other spreadsheets. The mark at the start tells Excel
 * that it is UTF-8, so names with accents stay right.
 */
export function toCsv(rows: Cell[][]): string {
  const lines = rows.map((row) => row.map(cellOf).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function cellOf(value: Cell): string {
  if (typeof value === "number") return String(value);
  // A spreadsheet would run text that starts like a formula, such as a name
  // that someone typed with "=" in front.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Saves the text as a file on the user's device. */
export function downloadCsv(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers are still reading it right after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
