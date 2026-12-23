import { registerPlugin } from "@capacitor/core";

/** android/app/src/main/java/com/ceritakopi/kasir/ExportFilePlugin.java */
interface ExportFilePlugin {
  /**
   * Puts a file in the exports folder of the cache, in place of the ones
   * before. The content is in base64.
   */
  write(file: { name: string; data: string }): Promise<{ uri: string }>;
  /** Copies a file of the folder to where the person saves it. */
  save(file: { name: string; type: string }): Promise<{ saved: boolean }>;
}

export const ExportFile = registerPlugin<ExportFilePlugin>("ExportFile");
