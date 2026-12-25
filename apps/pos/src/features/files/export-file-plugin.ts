import { registerPlugin } from "@capacitor/core";

/** The two apps of WhatsApp: the usual one and WhatsApp Business. */
export type WhatsApp = "whatsapp" | "business";

/** android/app/src/main/java/com/ceritakopi/kasir/ExportFilePlugin.java */
interface ExportFilePlugin {
  /**
   * Puts a file in the exports folder of the cache, in place of the ones
   * before. The content is in base64.
   */
  write(file: { name: string; data: string }): Promise<{ uri: string }>;
  /** Copies a file of the folder to where the person saves it. */
  save(file: { name: string; type: string }): Promise<{ saved: boolean }>;
  /** The apps of WhatsApp that are on the tablet. */
  whatsApps(): Promise<{ apps: WhatsApp[] }>;
  /**
   * Opens the chat with a number in WhatsApp, with a file of the folder and a
   * text ready to send. The number is only digits, with the country code.
   */
  sendToWhatsApp(message: {
    name: string;
    type: string;
    number: string;
    text: string;
    app: WhatsApp;
  }): Promise<void>;
}

export const ExportFile = registerPlugin<ExportFilePlugin>("ExportFile");
