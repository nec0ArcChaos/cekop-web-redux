import type { Finance, FinancePeriod, User } from "@cerita-kopi/api";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { heading, openPage, sari } from "../../test/app.tsx";
import { answer, requestCount } from "@cerita-kopi/ui/test/server.ts";

/** Takes care of the money, and nothing else. */
const fajar: User = {
  ...sari,
  id: 7,
  name: "Fajar",
  username: "fajar",
  permissions: ["finance"],
};

const totals = (income: number, expenses: number) => ({
  income,
  expenses,
  profit: income - expenses,
});

function period(first: string, other: Partial<FinancePeriod> = {}) {
  return {
    first,
    last: first,
    cafe: totals(0, 0),
    reservations: totals(0, 0),
    total: totals(0, 0),
    paidReservations: 0,
    recorded: 0,
    missing: 0,
    closed: false,
    ...other,
  };
}

/** The first two weeks of December. */
const december: Finance = {
  from: "2026-12-01",
  to: "2026-12-14",
  cafe: totals(2_400_000, 3_180_000),
  reservations: totals(750_000, 100_000),
  total: totals(3_150_000, 3_280_000),
  paidReservations: 5,
  periods: Array.from({ length: 14 }, (_, i) => {
    const first = `2026-12-${String(i + 1).padStart(2, "0")}`;
    if (i === 1)
      return period(first, {
        total: totals(400_000, 3_000_000),
        cafe: totals(250_000, 3_000_000),
        reservations: totals(150_000, 0),
        recorded: 1,
      });
    if (i === 4) return period(first, { missing: 1 });
    if (i === 6) return period(first, { closed: true });
    return period(first, {
      total: totals(250_000, 25_000),
      cafe: totals(250_000, 25_000),
      recorded: 1,
    });
  }),
  categories: [
    { category: "Sewa", cafe: 3_000_000, reservations: 0, total: 3_000_000 },
    { category: "Gaji", cafe: 0, reservations: 100_000, total: 100_000 },
  ],
  missing: ["2026-12-05"],
};

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/finance?from=2026-12-01&to=2026-12-14&step=day", {
    body: december,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

test("is in the menu for whoever takes care of the money", async () => {
  openPage("/", fajar);
  await userEvent.click(await screen.findByRole("link", { name: "Keuangan" }));
  await heading("Keuangan");
  await screen.findByText("Desember 2026");
});

test("stays closed for the others", async () => {
  openPage("/keuangan", sari);
  await heading("Kamu belum punya akses ke halaman ini");
  expect(requestCount("GET /api/finance")).toBe(0);
});

test("shows what each part earned, spent and kept", async () => {
  openPage("/keuangan", fajar);
  const total = (await heading("Total")).closest("section") as HTMLElement;
  expect(textOf(total)).toBe(
    "TotalPemasukanRp 3.150.000PengeluaranRp 3.280.000RugiRp 130.000",
  );
  const cafe = (await heading("Kafe")).closest("section") as HTMLElement;
  expect(textOf(cafe)).toContain("RugiRp 780.000");
  const reservations = (await heading("Reservasi")).closest(
    "section",
  ) as HTMLElement;
  expect(textOf(reservations)).toContain("ProfitRp 650.000");
  expect(textOf(reservations)).toContain("5 reservasi dibayar");
  expect(
    screen.getByText(/1 hari belum diimpor, jadi angkanya bisa lebih kecil/),
  ).toBeTruthy();
});

test("has the profit of every day in the graph and in a table", async () => {
  openPage("/keuangan", fajar);
  await heading("Profit per hari");
  const graph = screen.getByRole("group", { name: /^Grafik profit/ });
  const readout = graph.parentElement?.querySelector("[aria-live]");
  const says = () => textOf(readout as Element);

  act(() => graph.focus());
  expect(says()).toBe(
    "Profit Rp 225.000Sen, 14 DesPemasukan Rp 250.000 · Pengeluaran Rp 25.000",
  );
  await userEvent.keyboard("{Home}{ArrowRight}");
  expect(says()).toBe(
    "Rugi Rp 2.600.000Rab, 2 DesPemasukan Rp 400.000 · Pengeluaran Rp 3.000.000",
  );
  await userEvent.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
  expect(says()).toBe(
    "Belum diimporSab, 5 DesPemasukan Rp 0 · Pengeluaran Rp 0 · Belum diimpor",
  );

  const legend = graph.parentElement?.querySelector("ul") as HTMLElement;
  expect(within(legend).getAllByRole("listitem").map(textOf)).toEqual([
    "Profit",
    "Rugi",
    "Belum diimpor",
  ]);
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows.map(textOf).slice(0, 2)).toEqual([
    "TanggalPemasukanPengeluaranProfit",
    "Sen, 14 DesRp 250.000Rp 25.000Rp 225.000",
  ]);
  expect(textOf(rows[8])).toBe("Sen, 7 DesTutupRp 0Rp 0Rp 0");
  expect(textOf(rows[13])).toBe(
    "Rab, 2 DesRp 400.000Rp 3.000.000-Rp 2.600.000",
  );
});

test("lists what was spent per category", async () => {
  openPage("/keuangan", fajar);
  const section = (await heading("Pengeluaran per kategori")).closest(
    "section",
  ) as HTMLElement;
  expect(within(section).getAllByRole("listitem").map(textOf)).toEqual([
    "SewaRp 3.000.000Kafe Rp 3.000.000 · Reservasi Rp 0",
    "GajiRp 100.000Kafe Rp 0 · Reservasi Rp 100.000",
  ]);
  expect(
    within(section).getByRole("link", { name: "Lihat pengeluaran" }),
  ).toHaveProperty("search", "?bulan=2026-12");
});

test("shows a year by month", async () => {
  answer("GET /api/finance?from=2026-01-01&to=2026-12-14&step=month", {
    body: {
      ...december,
      from: "2026-01-01",
      periods: [period("2026-11-01"), period("2026-12-01")],
      missing: [],
    },
  });
  openPage("/keuangan", fajar);
  await userEvent.click(await screen.findByRole("link", { name: "Tahun" }));
  await heading("Profit per bulan");
  expect(screen.getByText("2026")).toBeTruthy();
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows.map(textOf).slice(1)).toEqual([
    "Desember 2026Rp 0Rp 0Rp 0",
    "November 2026Rp 0Rp 0Rp 0",
  ]);
});

test("shows one day, without a graph", async () => {
  answer("GET /api/finance?from=2026-12-13&to=2026-12-13&step=day", {
    body: {
      ...december,
      from: "2026-12-13",
      to: "2026-12-13",
      periods: [period("2026-12-13")],
      categories: [],
      missing: [],
    },
  });
  openPage("/keuangan?lihat=hari&periode=2026-12-13", fajar);
  await screen.findByText("Minggu, 13 Desember 2026");
  await screen.findByText("Belum ada pengeluaran.");
  expect(screen.queryByRole("group", { name: /^Grafik/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Periode berikutnya" })).toBeTruthy();
});
