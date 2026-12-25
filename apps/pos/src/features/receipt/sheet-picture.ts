import logoUrl from "@cerita-kopi/ui/logo.svg";
import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { fonts, layOut, SHEET_WIDTH, type Mark } from "./sheet-layout.ts";
import type { Sheet } from "./sheet.ts";

/** Three pixels for each CSS pixel, so that it is sharp on a phone. */
const MOST_SCALE = 3;
/** Less for a long day, so that it fits in the memory of a tablet. */
const MOST_PIXELS = 12_000_000;
/** Browsers do not make a canvas much taller. */
const MOST_HEIGHT = 32_000;

/** A receipt drawn on a canvas, for a file. */
export type Picture = {
  /** In pixels. */
  width: number;
  height: number;
  encode: (type: "image/png" | "image/jpeg") => Promise<Uint8Array>;
};

export async function drawSheet(sheet: Sheet): Promise<Picture> {
  const [logo] = await Promise.all([loadLogo(), loadFonts()]);
  const measuring = contextOf(document.createElement("canvas"));
  const { height, marks } = layOut(sheet, (text, font) => {
    measuring.font = font;
    return measuring.measureText(text).width;
  });

  const scale = Math.min(
    MOST_SCALE,
    Math.sqrt(MOST_PIXELS / (SHEET_WIDTH * height)),
    MOST_HEIGHT / height,
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(SHEET_WIDTH * scale);
  canvas.height = Math.round(height * scale);
  const context = contextOf(canvas);
  context.scale(canvas.width / SHEET_WIDTH, canvas.height / height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, SHEET_WIDTH, height);
  paint(context, marks, logo);

  return {
    width: canvas.width,
    height: canvas.height,
    encode: (type) => encode(canvas, type),
  };
}

function paint(
  context: CanvasRenderingContext2D,
  marks: Mark[],
  logo: HTMLImageElement | undefined,
) {
  context.textBaseline = "middle";
  for (const mark of marks) {
    if (mark.kind === "logo") {
      if (logo) context.drawImage(logo, mark.x, mark.y, mark.size, mark.size);
    } else if (mark.kind === "line") {
      context.strokeStyle = mark.color;
      context.lineWidth = 1;
      context.setLineDash(mark.dashed ? [4, 3] : []);
      context.beginPath();
      context.moveTo(mark.x, mark.y + 0.5);
      context.lineTo(mark.x + mark.width, mark.y + 0.5);
      context.stroke();
    } else {
      context.font = mark.font;
      context.fillStyle = mark.color;
      context.textAlign = mark.align;
      context.fillText(mark.text, mark.x, mark.y);
      if (mark.struck) {
        const { width } = context.measureText(mark.text);
        const left = mark.align === "right" ? mark.x - width : mark.x;
        context.fillRect(left, mark.y, width, 1.25);
      }
    }
  }
}

/** Without the logo, the receipt still has the name of the café. */
async function loadLogo() {
  const image = new Image();
  image.src = logoUrl;
  try {
    await image.decode();
    return image;
  } catch {
    return undefined;
  }
}

/** A font that does not load is drawn in another one. */
async function loadFonts() {
  await Promise.all(
    Object.values(fonts).map((font) => document.fonts.load(font)),
  ).catch(() => {});
}

function contextOf(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) throw cannotDraw();
  return context;
}

function encode(
  canvas: HTMLCanvasElement,
  type: "image/png" | "image/jpeg",
): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(cannotDraw());
        blob
          .arrayBuffer()
          .then((bytes) => resolve(new Uint8Array(bytes)), reject);
      },
      type,
      // The quality of a JPEG, at which the text looks as sharp as in a PNG.
      0.95,
    ),
  );
}

const cannotDraw = () =>
  new Refusal(
    "Struk tidak bisa dibuat. Tutup aplikasi lain di tablet, lalu coba lagi.",
  );
