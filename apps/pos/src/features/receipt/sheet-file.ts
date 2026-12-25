import { pdfOfJpeg } from "../../lib/pdf.ts";
import type { OutgoingFile } from "../files/export-file.ts";
import { drawSheet } from "./sheet-picture.ts";
import type { Sheet } from "./sheet.ts";

export type SheetFormat = "pdf" | "png";

/** A receipt as a file. The name is without the extension. */
export async function sheetFile(
  sheet: Sheet,
  format: SheetFormat,
  name: string,
): Promise<OutgoingFile> {
  const picture = await drawSheet(sheet);
  if (format === "png") {
    const content = await picture.encode("image/png");
    return { name: `${name}.png`, type: "image/png", content };
  }
  const { width, height } = picture;
  const bytes = await picture.encode("image/jpeg");
  return {
    name: `${name}.pdf`,
    type: "application/pdf",
    content: pdfOfJpeg(
      { bytes, width, height },
      `${sheet.title}, ${sheet.subtitle}`,
    ),
  };
}
