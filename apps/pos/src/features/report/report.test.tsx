import { readFile, type ReadRow } from "@cerita-kopi/excel/format.ts";
import {
  signedText,
  soldFormat,
  summaryFormat,
  type SignedSales,
  type SoldKey,
  type SummaryKey,
} from "@cerita-kopi/excel/sales.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { fromBase64 } from "../../lib/base64.ts";
import { dayOf } from "../../lib/day.ts";
import { catchDownloads, type Download } from "../../test/downloads.ts";
import {
  dika,
  openApp,
  sari,
  seedAccounts,
  seedMenu,
} from "../../test/seed.tsx";
import type { CashRecord } from "../cash/counts.ts";
import { cashierKey } from "../cashier-key/cashier-key.ts";
import type { Order } from "../order/order.ts";
import type { PaidOrder, Payment } from "../payment/payment.ts";
import { drawSheet } from "../receipt/sheet-picture.ts";
import { inOneStep } from "../storage/storage.ts";

// jsdom cannot draw, so the picture is only the kind of file it was made for.
vi.mock("../receipt/sheet-picture.ts", () => ({ drawSheet: vi.fn() }));

const yesterday = dayOf(new Date(Date.now() - 86_400_000));
const at = (time: string) => new Date(`${yesterday}T${time}:00+07:00`);
const byDika = { id: dika.id, name: "Dika" };

const latte = { code: "M-0011", name: "Latte, Panas", price: 20_000 };
const iced = { code: "M-0012", name: "Latte, Dingin", price: 22_000 };
const tubruk = { code: "M-0021", name: "Tubruk", price: 12_500 };
const toast = { code: "M-0041", name: "Roti bakar", price: 15_000 };

const paid = (
  number: number,
  time: string,
  items: Order["items"],
  payment: Payment,
  extra: Partial<PaidOrder> & { discount?: Order["discount"] } = {},
): PaidOrder => {
  const { discount, ...rest } = extra;
  return {
    id: `0193e1a0-0000-7000-8000-00000000010${number}`,
    number,
    day: yesterday,
    cashier: byDika,
    madeAt: at(time),
    order: { items, customerName: "", service: "dine_in", discount },
    payment,
    ...rest,
  };
};

const orders = [
  // 52.500
  paid(
    1,
    "09:00",
    [
      { ...latte, quantity: 2 },
      { ...tubruk, quantity: 1 },
    ],
    {
      method: "cash",
      received: 60_000,
    },
  ),
  // 34.500 with 10% off, which is 3.500
  paid(
    2,
    "10:00",
    [
      { ...iced, quantity: 1 },
      { ...tubruk, quantity: 1 },
    ],
    { method: "qris" },
    { discount: { kind: "percent", value: 10 } },
  ),
  paid(
    3,
    "11:00",
    [{ ...toast, quantity: 1 }],
    { method: "cash", received: 15_000 },
    {
      cancellation: {
        by: { id: sari.id, name: "Sari" },
        at: at("11:05"),
        reason: "Salah pesan",
      },
    },
  ),
  // Before a new menu with another price.
  paid(4, "12:00", [{ ...latte, price: 18_000, quantity: 1 }], {
    method: "cash",
    received: 20_000,
  }),
];

const count = (
  kind: CashRecord["kind"],
  amount: number,
  time: string,
): CashRecord => ({
  id: `count-${kind}`,
  day: yesterday,
  kind,
  amount,
  note: "",
  by: byDika,
  at: at(time),
});

beforeEach(async () => {
  await seedAccounts([dika, sari], sari);
  await seedMenu();
  await inOneStep(async (step) => {
    for (const order of orders) await step.put("orders", order);
    await step.put("counts", count("opening", 100_000, "08:00"));
    await step.put("counts", count("closing", 170_500, "22:00"));
  });
});

const textOf = (element: Element) =>
  element.textContent?.replace(/\s+/g, " ").trim();

test("lists the days with sales, the latest first", async () => {
  await inOneStep((step) =>
    step.put("counts", {
      ...count("opening", 50_000, "08:00"),
      id: "today",
      day: dayOf(new Date()),
    }),
  );
  openApp("/harian");
  const links = await screen.findAllByRole("link", { name: /20/ });
  const days = links.filter((link) =>
    link.getAttribute("href")?.startsWith("/harian/"),
  );
  expect(days.map((link) => link.getAttribute("href"))).toEqual([
    `/harian/${dayOf(new Date())}`,
    `/harian/${yesterday}`,
  ]);
  expect(textOf(days[0])).toContain("Hari ini");
});

test("shows all sales of a day on one receipt", async () => {
  openApp(`/harian/${yesterday}`);
  const receipt = await screen.findByRole("region", { name: "Struk harian" });
  const sold = within(receipt).getByRole("list", { name: "Terjual" });
  expect(within(sold).getAllByRole("listitem").map(textOf)).toEqual(
    [
      "Latte, Panas2 × Rp 20.000Rp 40.000",
      "Tubruk2 × Rp 12.500Rp 25.000",
      "Latte, Dingin1 × Rp 22.000Rp 22.000",
      "Latte, Panas1 × Rp 18.000Rp 18.000",
    ].map((line) => line.replaceAll(" ", " ")),
  );

  const row = (name: string) =>
    textOf(
      within(receipt).getAllByText(name, { selector: "dt" })[0].parentElement!,
    );
  expect(row("Pesanan")).toBe("Pesanan3");
  expect(row("Subtotal")).toBe("SubtotalRp 105.000");
  expect(row("Diskon")).toBe("Diskon−Rp 3.500");
  expect(row("Total")).toBe("TotalRp 101.500");
  expect(row("Tunai")).toBe("TunaiRp 70.500");
  expect(row("QRIS")).toBe("QRISRp 31.000");
  expect(textOf(receipt)).toContain(
    "Pesanan 3Salah pesan, oleh Sari pukul 11.05Rp 15.000",
  );
  expect(row("Selisih")).toContain("Sesuai");
});

async function exportDay(day: string): Promise<Download> {
  const files = catchDownloads();
  openApp(`/harian/${day}`);
  const buttons = await screen.findByRole("group", {
    name: "Ekspor penjualan",
  });
  await userEvent.click(
    within(buttons).getByRole("button", { name: "Bagikan" }),
  );
  await screen.findByText(/sudah diunduh/);
  expect(files).toHaveLength(1);
  return files[0];
}

/** What the back office does with the file. */
async function check(file: Download, change?: (sales: SignedSales) => void) {
  const bytes = new Uint8Array(await file.blob.arrayBuffer());
  const [summary] = readFile(summaryFormat, bytes)
    .rows as ReadRow<SummaryKey>[];
  const sold = readFile(soldFormat, bytes).rows as ReadRow<SoldKey>[];
  const whole = (value: unknown) => value as number;
  const sales: SignedSales = {
    day: summary.day as string,
    orders: whole(summary.orders),
    total: whole(summary.total),
    discount: whole(summary.discount),
    cash: whole(summary.cash),
    qris: whole(summary.qris),
    cancelled: whole(summary.cancelled),
    cancelledTotal: whole(summary.cancelledTotal),
    opening: summary.opening as number | undefined,
    closing: summary.closing as number | undefined,
    key: summary.key as string,
    items: sold.map(({ code, price, quantity }) => ({
      code: code as string,
      price: whole(price),
      quantity: whole(quantity),
    })),
  };
  change?.(sales);

  const key = await cashierKey();
  expect(summary.key).toBe(key.id);
  const publicKey = await crypto.subtle.importKey(
    "spki",
    fromBase64(key.publicKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  const signed = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    publicKey,
    fromBase64(summary.signature as string),
    new TextEncoder().encode(signedText(sales)),
  );
  return { sales, signed };
}

test("exports a signed file that the back office can check", async () => {
  const file = await exportDay(yesterday);
  expect(file.name).toBe(`penjualan-${yesterday}.xlsx`);

  const { sales, signed } = await check(file);
  expect(signed).toBe(true);
  expect(sales).toEqual({
    day: yesterday,
    orders: 3,
    total: 101_500,
    discount: 3_500,
    cash: 70_500,
    qris: 31_000,
    cancelled: 1,
    cancelledTotal: 15_000,
    opening: 100_000,
    closing: 170_500,
    key: expect.stringMatching(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/),
    items: [
      { code: "M-0011", price: 20_000, quantity: 2 },
      { code: "M-0021", price: 12_500, quantity: 2 },
      { code: "M-0012", price: 22_000, quantity: 1 },
      { code: "M-0011", price: 18_000, quantity: 1 },
    ],
  });

  const changed = await check(file, (sales) => {
    sales.total += 10_000;
  });
  expect(changed.signed).toBe(false);
});

test("says that today is not over yet", async () => {
  await inOneStep((step) =>
    step.put("orders", {
      ...orders[0],
      id: "today",
      day: dayOf(new Date()),
      madeAt: new Date(),
    }),
  );
  const file = await exportDay(dayOf(new Date()));
  expect((await check(file)).sales.total).toBe(52_500);
  expect(screen.getByText(/Hari ini belum selesai/)).toBeTruthy();
});

test("saves the receipt as a PDF or a picture", async () => {
  vi.mocked(drawSheet).mockResolvedValue({
    width: 1080,
    height: 2160,
    encode: async (type) => new TextEncoder().encode(type),
  });
  const files = catchDownloads();
  openApp(`/harian/${yesterday}`);
  const buttons = await screen.findByRole("group", { name: "Simpan struk" });
  const press = (name: string) =>
    userEvent.click(within(buttons).getByRole("button", { name }));

  await press("Simpan di tablet");
  await screen.findByText(`struk-harian-${yesterday}.pdf sudah diunduh.`);
  await userEvent.click(screen.getByRole("radio", { name: "Gambar (PNG)" }));
  await press("Bagikan");
  await screen.findByText(`struk-harian-${yesterday}.png sudah diunduh.`);

  const [pdf, png] = files;
  expect(pdf.blob.type).toBe("application/pdf");
  expect(await pdf.blob.text()).toMatch(/^%PDF-1\.4\n[^]*image\/jpeg/);
  expect(png.blob.type).toBe("image/png");
  expect(await png.blob.text()).toBe("image/png");

  // What the screen shows, and when the file was made.
  const [sheet] = vi.mocked(drawSheet).mock.calls[0];
  expect(sheet.title).toBe("Struk harian");
  expect(sheet.parts.map((part) => part.heading)).toEqual([
    undefined,
    undefined,
    undefined,
    "Dibatalkan",
    "Kas",
  ]);
  expect(sheet.closing).toMatch(/^Dibuat \d+ \w+ \d{4} pukul \d\d\.\d\d$/);
});

test("says so if a day has no sales", async () => {
  openApp("/harian/2026-01-01");
  await screen.findByText("Belum ada penjualan di tanggal ini.");
  expect(screen.queryByRole("group", { name: "Simpan struk" })).toBeNull();
  expect(screen.queryByRole("group", { name: "Ekspor penjualan" })).toBeNull();
});
