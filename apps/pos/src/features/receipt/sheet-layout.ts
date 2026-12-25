import type { Sheet, SheetItem, SheetRow } from "./sheet.ts";

/** How wide a text is in a font, in the units of the layout. */
export type Measure = (text: string, font: string) => number;

/** Something to draw, and where. */
export type Mark =
  | { kind: "logo"; x: number; y: number; size: number }
  | {
      kind: "text";
      text: string;
      /** Where the text starts, ends or has its middle, as `align` says. */
      x: number;
      /** The middle of the line. */
      y: number;
      font: string;
      color: string;
      align: "left" | "right" | "center";
      struck?: boolean;
    }
  | {
      kind: "line";
      x: number;
      y: number;
      width: number;
      color: string;
      dashed: boolean;
    };

/** About as wide as a receipt on a phone, in CSS pixels. */
export const SHEET_WIDTH = 360;

const SIDE = 22;
const CONTENT = SHEET_WIDTH - 2 * SIDE;
const ENDS = 26;
const LOGO = 56;
/** Above and below the dashed line between parts. */
const PART_GAP = 14;
const COLUMN_GAP = 16;

const body = (weight: number, size: number) =>
  `${weight} ${size}px "Plus Jakarta Sans Variable", sans-serif`;

/** The fonts of the app, as on the screen. */
export const fonts = {
  brand: body(600, 15),
  title: '600 26px "Fredoka Variable", sans-serif',
  text: body(400, 15),
  strong: body(700, 15),
  small: body(400, 13),
  outcome: body(700, 17),
};

type Style = keyof typeof fonts;

const lineHeights: Record<Style, number> = {
  brand: 22,
  title: 34,
  text: 22,
  strong: 22,
  small: 19,
  outcome: 25,
};

/**
 * The light colors of packages/ui/src/global.css. A receipt is white like
 * paper, also in dark mode.
 */
const colors = {
  ink: "#1b3a68",
  soft: "#4a6388",
  dashes: "#7089b5",
  line: "#d3dfee",
  error: "#c2304d",
};

/** Places a receipt from top to bottom, the way SheetView shows it. */
export function layOut(sheet: Sheet, measure: Measure) {
  const marks: Mark[] = [];
  let y = ENDS;

  /** Lines of one style under each other. */
  function write(
    lines: string[],
    style: Style,
    x: number,
    align: "left" | "center",
    color = colors.ink,
  ) {
    for (const text of lines) {
      const height = lineHeights[style];
      marks.push({
        kind: "text",
        text,
        x,
        y: y + height / 2,
        font: fonts[style],
        color,
        align,
      });
      y += height;
    }
  }

  const center = (text: string, style: Style, color?: string) =>
    write(
      wrap(text, fonts[style], CONTENT, measure),
      style,
      SHEET_WIDTH / 2,
      "center",
      color,
    );

  function line(dashed: boolean, color: string) {
    marks.push({ kind: "line", x: SIDE, y, width: CONTENT, color, dashed });
  }

  /** A name on the left, and an amount on the right of its first line. */
  function pair(
    name: string,
    value: string,
    style: Style,
    color: string,
    struck?: boolean,
  ) {
    const font = fonts[style];
    const nameWidth = Math.max(
      CONTENT - measure(value, font) - COLUMN_GAP,
      CONTENT / 3,
    );
    marks.push({
      kind: "text",
      text: value,
      x: SHEET_WIDTH - SIDE,
      y: y + lineHeights[style] / 2,
      font,
      color,
      align: "right",
      struck,
    });
    write(wrap(name, font, nameWidth, measure), style, SIDE, "left");
    return nameWidth;
  }

  function row({ name, value, strong, outcome }: SheetRow) {
    if (outcome) {
      y += 6;
      line(false, colors.line);
      y += 10;
    }
    const style = outcome ? "outcome" : strong ? "strong" : "text";
    pair(name, value, style, outcome === "wrong" ? colors.error : colors.ink);
  }

  function item({ name, note, value, struck }: SheetItem) {
    const width = pair(name, value, "text", colors.ink, struck);
    write(
      wrap(note, fonts.small, width, measure),
      "small",
      SIDE,
      "left",
      colors.soft,
    );
  }

  function dashes() {
    y += PART_GAP;
    line(true, colors.dashes);
    y += PART_GAP;
  }

  marks.push({ kind: "logo", x: (SHEET_WIDTH - LOGO) / 2, y, size: LOGO });
  y += LOGO + 8;
  center("Cerita Kopi", "brand");
  center(sheet.title, "title");
  center(sheet.subtitle, "small", colors.soft);

  for (const part of sheet.parts) {
    dashes();
    if (part.heading) {
      write(
        wrap(part.heading, fonts.strong, CONTENT, measure),
        "strong",
        SIDE,
        "left",
      );
      y += 8;
    }
    if (part.kind === "rows") {
      part.rows.forEach((one, at) => {
        if (at > 0) y += 4;
        row(one);
      });
    } else {
      part.items.forEach((one, at) => {
        if (at > 0) y += 10;
        item(one);
      });
    }
  }
  if (sheet.closing) {
    dashes();
    center(sheet.closing, "text");
  }
  return { height: Math.ceil(y + ENDS), marks };
}

/** Splits a text into lines that fit, between words where it can. */
export function wrap(
  text: string,
  font: string,
  width: number,
  measure: Measure,
): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (measure(longer, font) <= width) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    // A word longer than a whole line goes on over the next one.
    for (const character of word) {
      if (line && measure(line + character, font) > width) {
        lines.push(line);
        line = "";
      }
      line += character;
    }
  }
  if (line || lines.length === 0) lines.push(line);
  return lines;
}
