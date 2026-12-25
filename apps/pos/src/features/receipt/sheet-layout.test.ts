import { expect, test } from "vitest";
import { layOut, SHEET_WIDTH, wrap, type Mark } from "./sheet-layout.ts";
import type { Sheet } from "./sheet.ts";

/** Every character 8 wide, like on a typewriter. */
const measure = (text: string) => text.length * 8;

test("breaks lines between words, and a long word where it must", () => {
  expect(wrap("Kopi Susu Mantan Rasa Pacar", "", 100, measure)).toEqual([
    "Kopi Susu",
    "Mantan Rasa",
    "Pacar",
  ]);
  expect(wrap("Superkalifragilistik", "", 64, measure)).toEqual([
    "Superkal",
    "ifragili",
    "stik",
  ]);
  expect(wrap("", "", 64, measure)).toEqual([""]);
});

const sheet: Sheet = {
  title: "Struk harian",
  subtitle: "Kamis, 24 Desember 2026",
  parts: [
    {
      kind: "items",
      items: [
        {
          name: "Kopi Susu Mantan Rasa Pacar Spesial",
          note: "2 × Rp 25.000",
          value: "Rp 50.000",
        },
        {
          name: "Pesanan 3",
          note: "Salah pesan",
          value: "Rp 15.000",
          struck: true,
        },
      ],
    },
    {
      kind: "rows",
      heading: "Kas",
      rows: [
        { name: "Total", value: "Rp 50.000", strong: true },
        { name: "Selisih", value: "Kurang Rp 5.000", outcome: "wrong" },
      ],
    },
  ],
  closing: "Dibuat 24 Desember 2026 pukul 16.30",
};

type Text = Extract<Mark, { kind: "text" }>;

test("lays out a receipt the way the screen shows it", () => {
  const { height, marks } = layOut(sheet, measure);
  const texts = marks.filter((mark): mark is Text => mark.kind === "text");
  const text = (content: string) => {
    const found = texts.find((mark) => mark.text === content);
    if (!found) throw new Error(`No text ${content}`);
    return found;
  };

  expect(text("Struk harian")).toMatchObject({
    x: SHEET_WIDTH / 2,
    align: "center",
  });

  // The amount is on the first line of a long name, the note under the name.
  const [first, second] = [
    text("Kopi Susu Mantan Rasa Pacar"),
    text("Spesial"),
  ];
  const amount = texts.find((mark) => mark.text === "Rp 50.000");
  expect(amount).toMatchObject({ align: "right", y: first.y });
  expect(second.y).toBeGreaterThan(first.y);
  expect(text("2 × Rp 25.000").y).toBeGreaterThan(second.y);
  expect(text("Rp 15.000").struck).toBe(true);

  expect(text("Total").font).toMatch(/^700 /);
  expect(text("Kurang Rp 5.000")).toMatchObject({ color: "#c2304d" });
  const lines = marks.filter((mark) => mark.kind === "line");
  // Before each part and the closing, and above the outcome of the count.
  expect(lines.map(({ dashed }) => dashed)).toEqual([true, true, false, true]);
  expect(height).toBeGreaterThan(text("Dibuat 24 Desember 2026 pukul 16.30").y);
});
