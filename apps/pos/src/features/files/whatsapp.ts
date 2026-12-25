import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { Capacitor } from "@capacitor/core";
import { download, writeToCache, type OutgoingFile } from "./export-file.ts";
import { ExportFile, type WhatsApp } from "./export-file-plugin.ts";

export type { WhatsApp };

export const whatsAppNames: Record<WhatsApp, string> = {
  whatsapp: "WhatsApp",
  business: "WhatsApp Business",
};

/** In a browser, as in `pnpm dev`, a link opens the chat in either app. */
export async function whatsAppsOnTablet(): Promise<WhatsApp[]> {
  if (!Capacitor.isNativePlatform()) return ["whatsapp"];
  const { apps } = await ExportFile.whatsApps();
  return apps;
}

/** Whom the file goes to, and the text that goes with it. */
export type Chat = { number: string; text: string; app: WhatsApp };

/**
 * Opens the chat with the file and the text, ready to send. Nothing is sent
 * until the person presses send in WhatsApp. A browser downloads the file and
 * opens the chat without it.
 */
export async function sendToWhatsApp(
  file: OutgoingFile,
  chat: Chat,
): Promise<"opened" | "downloaded"> {
  if (!Capacitor.isNativePlatform()) {
    download(file);
    window.open(chatLink(chat), "_blank", "noopener");
    return "downloaded";
  }
  await writeToCache(file);
  try {
    const { name, type } = file;
    await ExportFile.sendToWhatsApp({ name, type, ...chat });
    return "opened";
  } catch (error) {
    throw new Refusal(
      `${whatsAppNames[chat.app]} tidak bisa dibuka. Coba lagi.`,
      {},
      { cause: error },
    );
  }
}

const chatLink = ({ number, text }: Chat) =>
  `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
