import { xlsxType } from "@cerita-kopi/excel/format.ts";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../../app/query-client.ts";
import { fromBase64 } from "../../lib/base64.ts";
import { catchDownloads } from "../../test/downloads.ts";
import { ExportButtons } from "./export-buttons.tsx";
import { exportFile, type OutgoingFile } from "./export-file.ts";
import { ExportFile } from "./export-file-plugin.ts";

// The plugins only work in the app, so these tests play Android.
vi.mock("@capacitor/share", () => ({ Share: { share: vi.fn() } }));
vi.mock("./export-file-plugin.ts", () => ({
  ExportFile: { write: vi.fn(), save: vi.fn() },
}));

const inApp = () =>
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);

const backup: OutgoingFile = {
  name: "cadangan-kasir-2026-12-23-2100.json",
  type: "application/json",
  content: '{"menu":"Kopi Susu Aren — Rp 18.000"}',
};

const sales: OutgoingFile = {
  name: "penjualan-2026-12-23.xlsx",
  type: xlsxType,
  content: new Uint8Array([80, 75, 3, 4, 0, 255]),
};

const cache = "file:///data/user/0/com.ceritakopi.kasir/cache/exports";

/** What went into the cache of the app. */
const written = () => {
  const [{ name, data }] = vi.mocked(ExportFile.write).mock.calls[0];
  return { name, bytes: fromBase64(data) };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(ExportFile.write).mockImplementation(async ({ name }) => ({
    uri: `${cache}/${name}`,
  }));
  vi.mocked(ExportFile.save).mockResolvedValue({ saved: true });
  vi.mocked(Share.share).mockResolvedValue({ activityType: "com.whatsapp" });
});

test("downloads the file in a browser", async () => {
  const files = catchDownloads();
  expect(await exportFile(backup, "share")).toBe("downloaded");
  expect(await exportFile(sales, "save")).toBe("downloaded");

  expect(files.map(({ name }) => name)).toEqual([backup.name, sales.name]);
  expect(await files[0].blob.text()).toBe(backup.content);
  expect(new Uint8Array(await files[1].blob.arrayBuffer())).toEqual(
    sales.content,
  );
  expect(ExportFile.write).not.toHaveBeenCalled();
});

test("shares a file from the cache of the app", async () => {
  inApp();
  expect(await exportFile(backup, "share")).toBe("shared");

  const { name, bytes } = written();
  expect(name).toBe(backup.name);
  expect(new TextDecoder().decode(bytes)).toBe(backup.content);
  expect(Share.share).toHaveBeenCalledWith({
    files: [`${cache}/${backup.name}`],
    dialogTitle: "Bagikan lewat",
  });
  expect(ExportFile.save).not.toHaveBeenCalled();
});

test("saves a file where the person picks", async () => {
  inApp();
  expect(await exportFile(sales, "save")).toBe("saved");

  expect(written()).toEqual({ name: sales.name, bytes: sales.content });
  // Only the name: the file itself would not fit in the state of the app.
  expect(ExportFile.save).toHaveBeenCalledWith({
    name: sales.name,
    type: xlsxType,
  });
  expect(Share.share).not.toHaveBeenCalled();
});

test("gives nothing when the person closes the menu or the window", async () => {
  inApp();
  vi.mocked(Share.share).mockRejectedValue(new Error("Share canceled"));
  vi.mocked(ExportFile.save).mockResolvedValue({ saved: false });
  expect(await exportFile(backup, "share")).toBeUndefined();
  expect(await exportFile(backup, "save")).toBeUndefined();
});

test("says what went wrong", async () => {
  inApp();
  vi.mocked(Share.share).mockRejectedValue(
    new Error("Can't share while sharing is in progress"),
  );
  await expect(exportFile(backup, "share")).rejects.toThrow(
    "Menu bagikan tidak bisa dibuka.",
  );
  vi.mocked(ExportFile.save).mockRejectedValue(
    new Error("The file could not be saved there."),
  );
  await expect(exportFile(backup, "save")).rejects.toThrow(
    "File tidak bisa disimpan di sana.",
  );
  vi.mocked(ExportFile.write).mockRejectedValue(
    new Error("The file could not be written."),
  );
  await expect(exportFile(backup, "share")).rejects.toThrow(
    "Pastikan penyimpanan tablet tidak penuh",
  );
});

test("counts a file as given out only when it was shared or saved", async () => {
  inApp();
  const exported = vi.fn(async () => {});
  render(
    <QueryClientProvider client={createQueryClient()}>
      <ExportButtons
        label="Cadangkan"
        file={() => backup}
        onExported={exported}
        next="Simpan juga di Google Drive."
      />
    </QueryClientProvider>,
  );
  const share = screen.getByRole("button", { name: "Bagikan" });
  const save = screen.getByRole("button", { name: "Simpan di tablet" });

  vi.mocked(Share.share).mockRejectedValueOnce(new Error("Share canceled"));
  await userEvent.click(share);
  await waitFor(() => expect(share.getAttribute("aria-busy")).toBe("false"));
  expect(exported).not.toHaveBeenCalled();
  expect(screen.queryByText(/sudah/)).toBeNull();

  await userEvent.click(share);
  await screen.findByText(
    `${backup.name} sudah dibagikan. Simpan juga di Google Drive.`,
  );
  expect(exported).toHaveBeenCalledWith(backup);

  vi.mocked(ExportFile.save).mockRejectedValueOnce(new Error("No space"));
  await userEvent.click(save);
  await screen.findByText(/File tidak bisa disimpan di sana/);
  expect(exported).toHaveBeenCalledTimes(1);

  await userEvent.click(save);
  await screen.findByText(
    `${backup.name} sudah disimpan. Simpan juga di Google Drive.`,
  );
  expect(exported).toHaveBeenCalledTimes(2);
});
