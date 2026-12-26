import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../../app/query-client.ts";
import { fromBase64 } from "../../lib/base64.ts";
import { catchDownloads } from "../../test/downloads.ts";
import { ExportFile } from "../files/export-file-plugin.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { SendReceipt } from "./send-receipt.tsx";
import { drawSheet } from "./sheet-picture.ts";

// The plugins only work in the app, so most tests play Android.
vi.mock("@capacitor/share", () => ({ Share: { share: vi.fn() } }));
vi.mock("../files/export-file-plugin.ts", () => ({
  ExportFile: {
    write: vi.fn(),
    save: vi.fn(),
    whatsApps: vi.fn(),
    sendToWhatsApp: vi.fn(),
  },
}));
vi.mock("./sheet-picture.ts", () => ({ drawSheet: vi.fn() }));

const inApp = () =>
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);

const rina: PaidOrder = {
  id: "0193e1a0-0000-7000-8000-000000000007",
  number: 7,
  day: "2026-12-25",
  cashier: { id: "0193e1a0-0000-7000-8000-000000000001", name: "Dika" },
  madeAt: new Date("2026-12-25T07:02:00Z"),
  order: {
    items: [
      { code: "M-0011", name: "Latte, Panas", quantity: 2, price: 20_000 },
    ],
    customerName: "Rina",
    service: "takeaway",
  },
  payment: { method: "qris" },
};
const nameless: PaidOrder = {
  ...rina,
  order: { ...rina.order, customerName: "" },
};

const file = "struk-cerita-kopi-2026-12-25-pesanan-7.pdf";
const cache = "file:///data/user/0/com.ceritakopi.kasir/cache/exports";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(drawSheet).mockResolvedValue({
    width: 1080,
    height: 2160,
    encode: async (type) => new TextEncoder().encode(type),
  });
  vi.mocked(ExportFile.write).mockImplementation(async ({ name }) => ({
    uri: `${cache}/${name}`,
  }));
  vi.mocked(ExportFile.whatsApps).mockResolvedValue({ apps: ["whatsapp"] });
  vi.mocked(ExportFile.sendToWhatsApp).mockResolvedValue();
  vi.mocked(Share.share).mockResolvedValue({ activityType: "com.google" });
});

function show(paid: PaidOrder) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SendReceipt paid={paid} />
    </QueryClientProvider>,
  );
}

const field = () => screen.findByLabelText("Nomor WhatsApp pelanggan");
const press = async (name: string) =>
  userEvent.click(await screen.findByRole("button", { name }));

test("opens the customer's chat with the receipt", async () => {
  inApp();
  show(rina);
  await userEvent.type(await field(), "0812-3456-789o");
  await press("Kirim lewat WhatsApp");
  await screen.findByText("Periksa kembali nomor ini.");
  expect(ExportFile.write).not.toHaveBeenCalled();

  await userEvent.clear(await field());
  await userEvent.type(await field(), "0812-3456-7890");
  await press("Kirim lewat WhatsApp");
  await screen.findByText(
    "WhatsApp sudah dibuka dan struk sudah dilampirkan. Tekan kirim di chat itu untuk mengirimnya.",
  );

  const [{ name, data }] = vi.mocked(ExportFile.write).mock.calls[0];
  expect(name).toBe(file);
  expect(new TextDecoder().decode(fromBase64(data))).toMatch(/^%PDF-1\.4\n/);
  expect(ExportFile.sendToWhatsApp).toHaveBeenCalledExactlyOnceWith({
    name: file,
    type: "application/pdf",
    number: "6281234567890",
    text: "Halo Rina, berikut struk Pesanan 7 dari Cerita Kopi. Terima kasih atas kunjungan Anda.",
    app: "whatsapp",
  });
  const [sheet] = vi.mocked(drawSheet).mock.calls[0];
  expect(sheet.title).toBe("Pesanan 7");
});

test("fills in the number of the order", async () => {
  inApp();
  show({ ...rina, order: { ...rina.order, customerPhone: "0812 3456 7890" } });
  expect(await screen.findByText("Diambil dari pesanan ini.")).toBeTruthy();
  await press("Kirim lewat WhatsApp");
  await screen.findByText(
    /^WhatsApp sudah dibuka dan struk sudah dilampirkan\./,
  );
  expect(ExportFile.sendToWhatsApp).toHaveBeenLastCalledWith(
    expect.objectContaining({ number: "6281234567890" }),
  );
});

test("has a button for each WhatsApp on the tablet", async () => {
  inApp();
  vi.mocked(ExportFile.whatsApps).mockResolvedValue({
    apps: ["whatsapp", "business"],
  });
  show(nameless);
  await userEvent.type(await field(), "+65 8123 4567");
  await press("Kirim lewat WhatsApp Business");
  await screen.findByText(
    /^WhatsApp Business sudah dibuka dan struk sudah dilampirkan\./,
  );
  expect(ExportFile.sendToWhatsApp).toHaveBeenLastCalledWith(
    expect.objectContaining({
      number: "6581234567",
      text: "Halo, berikut struk Pesanan 7 dari Cerita Kopi. Terima kasih atas kunjungan Anda.",
      app: "business",
    }),
  );

  // Enter in the field is the first button.
  await userEvent.type(await field(), "{Enter}");
  await screen.findByText(/^WhatsApp sudah dibuka/);
  expect(ExportFile.sendToWhatsApp).toHaveBeenLastCalledWith(
    expect.objectContaining({ app: "whatsapp" }),
  );
});

test("offers to share the receipt without WhatsApp", async () => {
  inApp();
  vi.mocked(ExportFile.whatsApps).mockResolvedValue({ apps: [] });
  show(rina);
  await screen.findByText(/^WhatsApp tidak terpasang di tablet ini\./);
  expect(screen.queryByLabelText("Nomor WhatsApp pelanggan")).toBeNull();

  await press("Bagikan");
  await screen.findByText(`${file} sudah dibagikan.`);
  expect(Share.share).toHaveBeenCalledWith({
    files: [`${cache}/${file}`],
    dialogTitle: "Bagikan lewat",
  });
});

test("says so when WhatsApp does not open", async () => {
  inApp();
  vi.mocked(ExportFile.sendToWhatsApp).mockRejectedValue(
    new Error("WhatsApp is not on this device."),
  );
  show(rina);
  await userEvent.type(await field(), "0812-3456-7890");
  await press("Kirim lewat WhatsApp");
  await screen.findByText("WhatsApp tidak bisa dibuka. Coba lagi.");
  await waitFor(() => expect(ExportFile.whatsApps).toHaveBeenCalledTimes(2));

  // By then, someone took it off the tablet.
  vi.mocked(ExportFile.whatsApps).mockResolvedValue({ apps: [] });
  await press("Kirim lewat WhatsApp");
  await screen.findByText(/^WhatsApp tidak terpasang di tablet ini\./);
});

test("downloads the receipt in a browser and opens the chat", async () => {
  const files = catchDownloads();
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  show(nameless);
  await userEvent.type(await field(), "0812 3456 7890");
  await press("Kirim lewat WhatsApp");
  await screen.findByText(
    "Struk sudah diunduh dan chat WhatsApp sudah dibuka. Lampirkan struk di chat itu, lalu tekan kirim.",
  );

  expect(files.map(({ name }) => name)).toEqual([file]);
  expect(files[0].blob.type).toBe("application/pdf");
  const text =
    "Halo, berikut struk Pesanan 7 dari Cerita Kopi. Terima kasih atas kunjungan Anda.";
  expect(open).toHaveBeenCalledWith(
    `https://wa.me/6281234567890?text=${encodeURIComponent(text)}`,
    "_blank",
    "noopener",
  );
  expect(ExportFile.whatsApps).not.toHaveBeenCalled();
});
