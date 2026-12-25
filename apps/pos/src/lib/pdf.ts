/** A JPEG picture and its size in pixels. */
export type Jpeg = { bytes: Uint8Array; width: number; height: number };

/** 80 mm, the width of a receipt roll, in the points of a PDF. */
const RECEIPT_WIDTH = (80 / 25.4) * 72;

/**
 * A PDF of one page that shows a picture, such as a receipt. The page is as
 * wide as a receipt roll, and as long as the picture needs.
 */
export function pdfOfJpeg({ bytes, width, height }: Jpeg, title: string) {
  const pageWidth = number(RECEIPT_WIDTH);
  const pageHeight = number((RECEIPT_WIDTH * height) / width);
  const drawing = `q\n${pageWidth} 0 0 ${pageHeight} 0 0 cm\n/Picture Do\nQ\n`;
  const objects: [dictionary: string, stream?: Uint8Array][] = [
    ["<< /Type /Catalog /Pages 2 0 R >>"],
    ["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"],
    [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Picture 4 0 R >> >> /Contents 5 0 R >>`,
    ],
    [
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`,
      bytes,
    ],
    [`<< /Length ${drawing.length} >>`, ascii(drawing)],
    [`<< /Title ${textOf(title)} /Creator ${textOf("Kasir Cerita Kopi")} >>`],
  ];

  const parts: Uint8Array[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? ascii(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };

  // Bytes above 127 on the second line tell programs that this is no text file.
  add("%PDF-1.4\n%");
  add(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets = objects.map(([dictionary, stream], at) => {
    const offset = length;
    add(`${at + 1} 0 obj\n${dictionary}\n`);
    if (stream) {
      add("stream\n");
      add(stream);
      add("\nendstream\n");
    }
    add("endobj\n");
    return offset;
  });

  // Where each object starts, so that readers can find them.
  const table = length;
  add(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets)
    add(`${String(offset).padStart(10, "0")} 00000 n \n`);
  add(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${table}\n%%EOF\n`,
  );

  const file = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

const number = (value: number) => String(Math.round(value * 100) / 100);

const ascii = (text: string) => new TextEncoder().encode(text);

/** Any text, such as a name with an emoji, as UTF-16 in hexadecimal. */
function textOf(text: string) {
  let hex = "FEFF";
  for (let at = 0; at < text.length; at++)
    hex += text.charCodeAt(at).toString(16).padStart(4, "0").toUpperCase();
  return `<${hex}>`;
}
