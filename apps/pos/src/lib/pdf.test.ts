import { expect, test } from "vitest";
import { pdfOfJpeg } from "./pdf.ts";

/** One character for each byte, so that places in the text are places in the file. */
const textOf = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");

test("makes a PDF that readers can find their way in", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0x00, 0x0a, 0xff, 0xd9]);
  const file = pdfOfJpeg(
    { bytes: jpeg, width: 1080, height: 2160 },
    "Struk harian, Kamis ☕",
  );
  const text = textOf(file);
  expect(text.startsWith("%PDF-1.4\n%")).toBe(true);

  const table = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)?.[1]);
  expect(text.slice(table, table + 5)).toBe("xref\n");
  const offsets = [...text.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map(
    ([, offset]) => Number(offset),
  );
  expect(offsets).toHaveLength(6);
  offsets.forEach((offset, at) =>
    expect(text.slice(offset).startsWith(`${at + 1} 0 obj\n`)).toBe(true),
  );

  // 80 mm wide, and as long as the picture.
  expect(text).toContain("/MediaBox [0 0 226.77 453.54]");
  const picture = text.indexOf("stream\n", offsets[3]) + "stream\n".length;
  expect(file.slice(picture, picture + jpeg.length)).toEqual(jpeg);
  expect(text.slice(picture + jpeg.length).startsWith("\nendstream")).toBe(
    true,
  );
  expect(text).toContain(`/Length ${jpeg.length} >>`);

  const drawing = /<< \/Length (\d+) >>\nstream\n([^]*?)\nendstream/.exec(
    text.slice(offsets[4]),
  );
  expect(drawing?.[2]).toBe("q\n226.77 0 0 453.54 0 0 cm\n/Picture Do\nQ\n");
  expect(Number(drawing?.[1])).toBe(drawing?.[2].length);

  const title = /\/Title <FEFF([0-9A-F]+)>/.exec(text)?.[1] ?? "";
  const units = title.match(/.{4}/g)?.map((unit) => parseInt(unit, 16)) ?? [];
  expect(String.fromCharCode(...units)).toBe("Struk harian, Kamis ☕");
});
