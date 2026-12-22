import type { Category, DayTotal, Report, User } from "@cerita-kopi/api";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { addDays } from "../../lib/dates.ts";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import { answer, requestCount } from "@cerita-kopi/ui/test/server.ts";

/** Sees the reports, but does not import sales. */
const nia: User = {
  ...sari,
  id: 8,
  name: "Nia",
  username: "nia",
  permissions: ["sales_reports"],
};

/** Imports what was sold, and can do nothing else. */
const lina: User = { ...nia, id: 9, name: "Lina", permissions: ["sales"] };

const variant = (id: number, name: string, price: number) => ({
  id,
  code: `M-${String(id).padStart(4, "0")}`,
  name,
  price,
  soldOut: false,
});
const product = { id: 3, version: 1, name: "Latte", active: true };
const menu: Category[] = [
  {
    id: 1,
    name: "Kopi",
    products: [
      {
        ...product,
        variants: [variant(31, "Panas", 20_000), variant(32, "Dingin", 22_000)],
      },
      {
        ...product,
        id: 4,
        name: "Mocha",
        active: false,
        variants: [variant(41, "", 24_000)],
      },
      { ...product, id: 6, name: "V60", variants: [variant(61, "", 0)] },
    ],
  },
  {
    id: 3,
    name: "Makanan",
    products: [
      { ...product, id: 8, name: "Donat", variants: [variant(81, "", 8_000)] },
    ],
  },
];

const latte = (variantId: number, name: string, quantity: number) => ({
  code: `M-00${variantId}`,
  variantId,
  category: "Kopi",
  name: `Latte, ${name}`,
  quantity,
  total: quantity * (variantId === 31 ? 20_000 : 22_000),
});

/** Every day sold 4 for Rp 100.000, except the ones given. */
function days(
  from: string,
  to: string,
  other: Record<string, Partial<DayTotal>> = {},
) {
  const all: DayTotal[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    all.push({
      date,
      recorded: true,
      closed: false,
      manual: false,
      quantity: 4,
      total: 100_000,
      discount: 0,
      cash: 0,
      qris: 0,
      ...other[date],
    });
  }
  return all;
}

const unrecorded = { recorded: false, quantity: 0, total: 0 };

function report(
  from: string,
  to: string,
  body: Partial<Report> & { other?: Record<string, Partial<DayTotal>> },
) {
  const { other, ...rest } = body;
  answer(`GET /api/sales/report?from=${from}&to=${to}`, {
    body: {
      firstDay: "2026-10-01",
      days: days(from, to, other),
      items: [],
      ...rest,
    },
  });
}

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/menu", { body: menu });
  report("2026-12-01", "2026-12-14", {
    other: {
      "2026-12-06": unrecorded,
      "2026-12-07": { ...unrecorded, closed: true },
      "2026-12-14": unrecorded,
    },
    items: [latte(32, "Dingin", 30), latte(31, "Panas", 14)],
  });
  report("2026-11-01", "2026-11-14", {
    items: [
      latte(31, "Panas", 20),
      {
        ...latte(32, "Dingin", 0),
        code: "M-0081",
        variantId: 81,
        category: "Makanan",
        name: "Donat",
        quantity: 4,
        total: 32_000,
      },
    ],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

async function stat(name: string) {
  const tile = (await screen.findByRole("heading", { name })).closest(
    "section",
  );
  return textOf(tile as Element);
}

async function rankedItems() {
  const section = (
    await screen.findByRole("heading", { name: "Menu" })
  ).closest("section");
  return within(section as HTMLElement)
    .getAllByRole("listitem")
    .map(textOf);
}

test("compares this month so far with as many days of the month before", async () => {
  openPage("/laporan", dika);
  expect(await stat("Pemasukan")).toBe(
    "PemasukanRp 1.100.000Turun 21% dari Rp 1.400.000 di 1–14 November 2026.",
  );
  expect(await stat("Terjual")).toBe(
    "Terjual44Turun 21% dari 56 di 1–14 November 2026.",
  );
  expect(await stat("Rata-rata per hari")).toBe(
    "Rata-rata per hariRp 100.000Dari 11 hari yang ada catatannya.",
  );

  // Everything was counted by hand, so nobody knows how it was paid.
  expect(screen.queryByText("Pembayaran di kasir")).toBeNull();

  // Not today, which is not over, and not the day the café was closed.
  await screen.findByText(/^1 hari belum diimpor/);
  expect(
    screen.getByRole("link", { name: "Min, 6 Des" }).getAttribute("href"),
  ).toBe("/penjualan/2026-12-06");
});

test("ranks the menu, with what nobody bought at the end", async () => {
  openPage("/laporan", dika);
  expect(await rankedItems()).toEqual([
    "Latte, Dingin30Rp 660.000lebih banyak30",
    "Latte, Panas14Rp 280.000lebih sedikit6",
    "Donat0Tidak terjuallebih sedikit4",
  ]);
});

test("shows the numbers of a bar from the keyboard as well", async () => {
  openPage("/laporan", dika);
  const graph = await screen.findByRole("group", { name: /^Grafik pemasukan/ });
  const readout = graph.parentElement?.querySelector("[aria-live]");
  const says = () => textOf(readout as Element);
  act(() => graph.focus());
  expect(says()).toBe("Belum diimporSen, 14 Des");

  await userEvent.keyboard("{ArrowLeft}");
  expect(says()).toBe("Rp 100.000Min, 13 Des4 terjual");
  await userEvent.keyboard("{Home}{ArrowLeft}");
  expect(says()).toBe("Rp 100.000Sel, 1 Des4 terjual");
  act(() => graph.blur());
  expect(says()).toMatch(/^Arahkan ke grafik/);

  // The table has the same numbers, the latest first.
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows.slice(1, 4).map(textOf)).toEqual([
    "Sen, 14 DesBelum diimpor0Rp 0",
    "Min, 13 Des4Rp 100.000",
    "Sab, 12 Des4Rp 100.000",
  ]);
  expect(textOf(rows[8])).toBe("Sen, 7 DesTutup0Rp 0");
});

test("shows weeks and months", async () => {
  report("2026-09-28", "2026-12-14", {});
  report("2026-07-06", "2026-09-21", {});
  openPage("/laporan", dika);
  await userEvent.click(
    await screen.findByRole("link", { name: "Per minggu" }),
  );
  await heading("Pemasukan per minggu");
  await screen.findByText("28 September – 20 Desember 2026");

  // The records start in the year before, so it has fewer days to count.
  report("2026-01-01", "2026-12-14", { firstDay: "2025-10-01" });
  report("2025-01-01", "2025-12-14", { firstDay: "2025-10-01" });
  report("2025-01-01", "2025-12-31", { firstDay: "2025-10-01" });
  report("2024-01-01", "2024-12-31", { firstDay: "2025-10-01" });
  await userEvent.click(screen.getByRole("link", { name: "Per bulan" }));
  await heading("Pemasukan per bulan");
  expect(await stat("Pemasukan")).toMatch(
    /di 1 Januari – 14 Desember 2025\. Catatannya baru mulai Rabu, 1 Oktober 2025\.$/,
  );
  await userEvent.click(
    screen.getByRole("link", { name: "Periode sebelumnya" }),
  );
  await screen.findByText("2025");
  expect(screen.getByRole("link", { name: "Periode berikutnya" })).toBeTruthy();
});

test("downloads the menu for a spreadsheet", async () => {
  const files: Blob[] = [];
  // jsdom has no files.
  URL.createObjectURL = (file: Blob | MediaSource) => {
    files.push(file as Blob);
    return "blob:laporan";
  };
  URL.revokeObjectURL = () => {};
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("penjualan-menu-2026-12-01-2026-12-14.csv");
    });

  openPage("/laporan", dika);
  await userEvent.click(
    await screen.findByRole("button", { name: "Unduh untuk Excel" }),
  );
  expect(click).toHaveBeenCalledOnce();
  // The mark at the start for Excel, which reading it as text leaves out.
  const start = new Uint8Array(await files[0].arrayBuffer()).slice(0, 3);
  expect([...start]).toEqual([0xef, 0xbb, 0xbf]);
  expect(await files[0].text()).toBe(
    "Kode,Menu,Kategori,Terjual,Pemasukan (Rp),Sebelumnya terjual\r\n" +
      'M-0032,"Latte, Dingin",Kopi,30,660000,0\r\n' +
      'M-0031,"Latte, Panas",Kopi,14,280000,20\r\n' +
      "M-0081,Donat,Makanan,0,0,4\r\n",
  );
  click.mockRestore();
});

test("shows how customers paid at the POS", async () => {
  report("2026-12-01", "2026-12-14", {
    other: {
      "2026-12-13": { cash: 60_000, qris: 40_000, discount: 5_000 },
      "2026-12-14": { cash: 100_000 },
    },
  });
  openPage("/laporan", dika);
  expect(await stat("Pembayaran di kasir")).toBe(
    "Pembayaran di kasirTunaiRp 160.000QRISRp 40.000" +
      "Diskon yang diberikanRp 5.000" +
      "Rp 1.200.000 lagi dari penjualan yang diisi manual tanpa cara bayarnya.",
  );
});

test("waits for the first sales", async () => {
  report("2026-12-01", "2026-12-14", { firstDay: undefined });
  openPage("/laporan", dika);
  await heading("Belum ada penjualan");
  expect(
    screen.getByRole("link", { name: "Impor penjualan" }).getAttribute("href"),
  ).toBe("/penjualan/impor");
});

test("is for whoever sees the reports, also without importing sales", async () => {
  openPage("/laporan", nia);
  const notice = (await screen.findByText(/^1 hari belum diimpor/))
    .parentElement;
  const missing = within(notice as HTMLElement);
  expect(missing.queryByRole("link")).toBeNull();
  expect(missing.getByText("Min, 6 Des")).toBeTruthy();
});

test("stays closed for others", async () => {
  openPage("/laporan", lina);
  await heading("Kamu belum punya akses ke halaman ini");
  expect(screen.queryByRole("link", { name: "Laporan" })).toBeNull();
  expect(requestCount("GET /api/sales/report")).toBe(0);
});
