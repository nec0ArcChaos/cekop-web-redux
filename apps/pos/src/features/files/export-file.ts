import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { toBase64 } from "../../lib/base64.ts";
import { ExportFile } from "./export-file-plugin.ts";

/** A file that the POS gives out, such as a backup. */
export type OutgoingFile = {
  name: string;
  type: string;
  content: string | Uint8Array;
};

/** Through the share menu of Android, or into a folder of the tablet. */
export type Way = "share" | "save";

/** What became of the file. In a browser, as in `pnpm dev`, it is downloaded. */
export type Outcome = "shared" | "saved" | "downloaded";

/**
 * Shares or saves a file. Gives nothing when the person closes the menu or
 * the window without picking anything.
 */
export async function exportFile(
  file: OutgoingFile,
  way: Way,
): Promise<Outcome | undefined> {
  if (!Capacitor.isNativePlatform()) {
    download(file);
    return "downloaded";
  }
  // The share menu reads the file from the cache. The save window only gets
  // its name: Android keeps that call in the saved state of the app, where a
  // large file would not fit.
  const uri = await writeToCache(file);
  return way === "share" ? share(uri) : save(file);
}

/** Into the exports folder of the app, where other apps can read it. */
export async function writeToCache({ name, content }: OutgoingFile) {
  const bytes =
    typeof content === "string" ? new TextEncoder().encode(content) : content;
  try {
    const { uri } = await ExportFile.write({ name, data: toBase64(bytes) });
    return uri;
  } catch (error) {
    throw new Refusal(
      "File tidak bisa dibuat. Pastikan penyimpanan tablet tidak penuh, lalu coba lagi.",
      {},
      { cause: error },
    );
  }
}

async function share(uri: string) {
  try {
    await Share.share({ files: [uri], dialogTitle: "Bagikan lewat" });
    return "shared";
  } catch (error) {
    if (error instanceof Error && error.message === "Share canceled") return;
    throw new Refusal(
      "Menu bagikan tidak bisa dibuka. Coba lagi, atau simpan filenya di tablet.",
      {},
      { cause: error },
    );
  }
}

async function save({ name, type }: OutgoingFile) {
  try {
    const { saved } = await ExportFile.save({ name, type });
    return saved ? "saved" : undefined;
  } catch (error) {
    throw new Refusal(
      "File tidak bisa disimpan di sana. Coba folder lain, misalnya Download.",
      {},
      { cause: error },
    );
  }
}

/** Into the Downloads folder of the browser. */
export function download({ name, type, content }: OutgoingFile) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers are still reading it right after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
