/**
 * What a receipt says. The screen shows it with SheetView, and a file draws
 * the same with drawSheet, so both always say the same.
 */
export type Sheet = {
  title: string;
  /** Under the title, such as the date. */
  subtitle: string;
  /** From top to bottom. A dashed line goes between them. */
  parts: SheetPart[];
  /** At the end, in the middle, such as a thank-you. */
  closing?: string;
};

export type SheetPart =
  | { kind: "rows"; heading?: string; rows: SheetRow[] }
  | {
      kind: "items";
      heading?: string;
      /** Names the list for screen readers, such as "Terjual". */
      label?: string;
      items: SheetItem[];
    };

/** A name and an amount, such as the total. */
export type SheetRow = {
  name: string;
  value: string;
  strong?: boolean;
  /** How a count came out: larger, with a line above, and red when wrong. */
  outcome?: "right" | "wrong";
};

/** Something on the receipt with a line about it, such as what was sold. */
export type SheetItem = {
  name: string;
  /** Smaller, under the name, such as "2 × Rp 20.000". */
  note: string;
  value: string;
  /** Crossed out, because it no longer counts. */
  struck?: boolean;
};
