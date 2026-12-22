import type { Expense, ExpenseCategory, User } from "@cerita-kopi/api";
import { readFile, writeFile } from "@cerita-kopi/excel/format.ts";
import { expenseFormat } from "@cerita-kopi/excel/expenses.ts";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

/** Takes care of the money, and nothing else. */
const fajar: User = {
  ...sari,
  id: 7,
  name: "Fajar",
  username: "fajar",
  permissions: ["finance"],
};

const categories: ExpenseCategory[] = [
  { id: 1, name: "Bahan baku", used: 2 },
  { id: 2, name: "Gaji", used: 1 },
  { id: 3, name: "Gas", used: 0 },
];

const milk: Expense = {
  id: 11,
  version: 1,
  date: "2026-12-03",
  unit: "cafe",
  categoryId: 1,
  category: "Bahan baku",
  description: "Susu 10 liter",
  amount: 180_000,
  addedBy: "Fajar",
  addedAt: "2026-12-03T05:00:00Z",
};
const salary: Expense = {
  ...milk,
  id: 12,
  date: "2026-12-10",
  unit: "reservations",
  categoryId: 2,
  category: "Gaji",
  description: "",
  amount: 500_000,
};
const wrong: Expense = {
  ...milk,
  id: 13,
  amount: 1_800_000,
  version: 2,
  cancelled: {
    by: "Dika",
    at: "2026-12-04T02:00:00Z",
    reason: "Kelebihan nol",
  },
};

const files: Blob[] = [];

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/expenses?from=2026-12-01&to=2026-12-14", {
    body: [salary, wrong, milk],
  });
  answer("GET /api/expense-categories", { body: categories });
  files.length = 0;
  URL.createObjectURL = (file: Blob | MediaSource) => {
    files.push(file as Blob);
    return "blob:pengeluaran";
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

test("is in the menu for whoever takes care of the money", async () => {
  openPage("/", fajar);
  await userEvent.click(
    await screen.findByRole("link", { name: "Pengeluaran" }),
  );
  await heading("Pengeluaran");
});

test("stays closed for the others", async () => {
  openPage("/pengeluaran", sari);
  await heading("Kamu belum punya akses ke halaman ini");
  expect(screen.queryByRole("link", { name: "Pengeluaran" })).toBeNull();
  expect(requestCount("GET /api/expenses")).toBe(0);
});

test("lists the expenses of the month, with the cancelled ones apart", async () => {
  openPage("/pengeluaran", dika);
  const total = await screen.findByText(/^Rp.680\.000$/);
  expect(textOf(total.nextElementSibling as Element)).toBe(
    "Kafe Rp 180.000 · Reservasi Rp 500.000",
  );

  const main = within(screen.getByRole("main"));
  const [counted, cancelled] = main.getAllByRole("list");
  expect(within(counted).getAllByRole("link").map(textOf)).toEqual([
    "GajiKam, 10 Des · ReservasiRp 500.000",
    "Bahan baku: Susu 10 literKam, 3 Des · KafeRp 180.000",
  ]);
  expect(within(cancelled).getByRole("link").getAttribute("href")).toBe(
    "/pengeluaran/13",
  );
  expect(within(cancelled).getByText("Dibatalkan: Kelebihan nol")).toBeTruthy();
});

test("downloads the month as a file that can be imported again", async () => {
  openPage("/pengeluaran", fajar);
  await userEvent.click(
    await screen.findByRole("button", { name: "Unduh bulan ini" }),
  );
  const bytes = new Uint8Array(await files[0].arrayBuffer());
  expect(readFile(expenseFormat, bytes).rows).toEqual([
    {
      line: 2,
      date: "2026-12-03",
      unit: "Kafe",
      category: "Bahan baku",
      description: "Susu 10 liter",
      amount: 180_000,
    },
    {
      line: 3,
      date: "2026-12-10",
      unit: "Reservasi",
      category: "Gaji",
      amount: 500_000,
    },
  ]);
});

test("says so when a month has nothing", async () => {
  answer("GET /api/expenses?from=2026-11-01&to=2026-11-30", { body: [] });
  openPage("/pengeluaran?bulan=2026-11", fajar);
  await screen.findByText("Belum ada pengeluaran di bulan ini.");
  expect(screen.getByRole("link", { name: "Bulan berikutnya" })).toBeTruthy();
});

test("writes down one expense after another", async () => {
  answer("POST /api/expenses", { status: 201, body: milk });
  openPage("/pengeluaran/baru", fajar);

  const date = (await screen.findByLabelText("Tanggal")) as HTMLInputElement;
  expect(date.value).toBe("2026-12-14");
  await userEvent.clear(date);
  await userEvent.type(date, "2026-12-03");
  await userEvent.click(screen.getByRole("radio", { name: "Kafe" }));
  await userEvent.selectOptions(
    screen.getByLabelText("Kategori"),
    "Bahan baku",
  );
  await userEvent.type(screen.getByLabelText("Keterangan"), "Susu 10 liter");
  await userEvent.type(screen.getByLabelText("Jumlah"), "180.000");
  await userEvent.click(screen.getByRole("button", { name: "Simpan" }));

  await screen.findByText(/^Bahan baku Rp.180\.000 sudah dicatat\.$/);
  expect(sentTo("POST /api/expenses")).toEqual({
    date: "2026-12-03",
    unit: "cafe",
    categoryId: 1,
    description: "Susu 10 liter",
    amount: 180_000,
  });
  expect(date.value).toBe("2026-12-03");
  expect(
    (screen.getByRole("radio", { name: "Kafe" }) as HTMLInputElement).checked,
  ).toBe(true);
  expect((screen.getByLabelText("Kategori") as HTMLSelectElement).value).toBe(
    "1",
  );
  expect((screen.getByLabelText("Keterangan") as HTMLInputElement).value).toBe(
    "",
  );
  expect((screen.getByLabelText("Jumlah") as HTMLInputElement).value).toBe("");
});

test("asks for what is missing", async () => {
  openPage("/pengeluaran/baru", fajar);
  await userEvent.click(await screen.findByRole("button", { name: "Simpan" }));
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(3);
  expect(requestCount("POST /api/expenses")).toBe(0);
});

test("cancels an expense with a reason", async () => {
  answer("GET /api/expenses/11", { body: milk });
  answer("PUT /api/expenses/11/cancellation", { body: wrong });
  openPage("/pengeluaran/11", fajar);

  await screen.findByRole("heading", { name: /^Rp.180\.000$/ });
  expect(screen.getByText("Kamis, 3 Desember 2026")).toBeTruthy();
  const main = within(screen.getByRole("main"));
  expect(main.getByRole("link", { name: "Pengeluaran" })).toHaveProperty(
    "pathname",
    "/pengeluaran",
  );
  await userEvent.type(screen.getByLabelText("Alasan"), "Salah catat");
  await userEvent.click(
    screen.getByRole("button", { name: "Batalkan pengeluaran" }),
  );

  await screen.findByText("Pengeluarannya sudah dibatalkan.");
  expect(sentTo("PUT /api/expenses/11/cancellation")).toEqual({
    version: 1,
    reason: "Salah catat",
  });
});

test("shows why an expense was cancelled", async () => {
  answer("GET /api/expenses/13", { body: wrong });
  openPage("/pengeluaran/13", fajar);
  await heading("Dibatalkan");
  expect(screen.getByText("Kelebihan nol")).toBeTruthy();
  expect(screen.queryByLabelText("Alasan")).toBeNull();
});

test("says so when an expense is not there", async () => {
  refuse("GET /api/expenses/99", 404, "Pengeluaran ini tidak ditemukan.");
  openPage("/pengeluaran/99", fajar);
  await heading("Pengeluaran tidak ditemukan");
});

const choose = async (bytes: Uint8Array) => {
  await userEvent.upload(
    await screen.findByLabelText("Pilih file Excel"),
    new File([bytes as BlobPart], "pengeluaran.xlsx"),
  );
};

const file = writeFile(expenseFormat, [
  { date: "2026-12-03", unit: "Kafe", category: "Bahan baku", amount: 180_000 },
  { date: "2026-12-05", unit: "reservasi", category: "Gas", amount: 25_000 },
  { date: "2026-12-05", unit: "Kafe", category: "Es batu", amount: 20_000 },
]);

const rows = [
  { date: "2026-12-03", unit: "cafe", category: "Bahan baku", amount: 180_000 },
  {
    date: "2026-12-05",
    unit: "reservations",
    category: "Gas",
    amount: 25_000,
  },
  { date: "2026-12-05", unit: "cafe", category: "Es batu", amount: 20_000 },
];

test("imports a file, without what is there already", async () => {
  answer("POST /api/expenses/import", {
    body: { added: 2, total: 45_000, skipped: [0], newCategories: ["Es batu"] },
  });
  openPage("/pengeluaran/impor", fajar);
  await choose(file);

  const save = await screen.findByRole("button", {
    name: "Simpan 2 pengeluaran",
  });
  expect(sentTo("POST /api/expenses/import")).toEqual({ rows, dryRun: true });
  const section = within(save.closest("section") as HTMLElement);
  expect(section.getAllByRole("listitem").map(textOf)).toEqual([
    "2 pengeluaran baru, jumlahnya Rp 45.000.",
    "Sudah tercatat, jadi dilewati: baris 2.",
    "Kategori baru: Es batu.",
  ]);

  await userEvent.click(save);
  await screen.findByText("Pengeluarannya sudah dicatat.");
  expect(sentTo("POST /api/expenses/import")).toEqual({ rows });
});

test("has nothing to save when the whole file is there already", async () => {
  answer("POST /api/expenses/import", {
    body: { added: 0, total: 0, skipped: [0, 1, 2], newCategories: [] },
  });
  openPage("/pengeluaran/impor", fajar);
  await choose(file);
  await screen.findByText("Tidak ada pengeluaran baru.");
  expect(screen.queryByRole("button", { name: /^Simpan/ })).toBeNull();
});

test("points at the rows that are not right", async () => {
  openPage("/pengeluaran/impor", fajar);
  await choose(
    writeFile(expenseFormat, [
      { date: "2026-12-03", unit: "Dapur", category: "Gas", amount: 1_000 },
      { date: "2026-12-03", unit: "Kafe", category: "Gas" },
    ]),
  );
  await screen.findByText(
    "Belum ada yang disimpan. Perbaiki filenya, lalu pilih lagi.",
  );
  expect(screen.getByText("Baris 3, kolom Jumlah: Wajib diisi.")).toBeTruthy();
  expect(
    screen.getByText("Baris 2, kolom Untuk: Isi Kafe atau Reservasi."),
  ).toBeTruthy();
  expect(requestCount("POST /api/expenses/import")).toBe(0);
});

test("shows where the server found a mistake in the file", async () => {
  refuse("POST /api/expenses/import", 422, "Tanggal ini belum tiba.", [
    { name: "rows[2].date", message: "Tanggal ini belum tiba." },
  ]);
  openPage("/pengeluaran/impor", fajar);
  await choose(file);
  await screen.findByText("Baris 4, kolom Tanggal: Tanggal ini belum tiba.");
});

test("adds, renames and deletes categories", async () => {
  answer("POST /api/expense-categories", {
    status: 201,
    body: { id: 4, name: "Internet", used: 0 },
  });
  answer("PUT /api/expense-categories/2", { status: 204 });
  answer("DELETE /api/expense-categories/3", { status: 204 });
  openPage("/pengeluaran/kategori", fajar);

  await screen.findByText("Dipakai 2 pengeluaran");
  expect(screen.queryByRole("button", { name: "Hapus Gaji" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Hapus Gas" }));
  expect(requestCount("DELETE /api/expense-categories/3")).toBe(1);

  await userEvent.click(
    screen.getByRole("button", { name: "Ganti nama Gaji" }),
  );
  const dialog = within(await screen.findByRole("dialog"));
  const name = dialog.getByLabelText("Nama");
  await userEvent.clear(name);
  await userEvent.type(name, "Gaji barista");
  await userEvent.click(dialog.getByRole("button", { name: "Simpan" }));
  expect(sentTo("PUT /api/expense-categories/2")).toEqual({
    name: "Gaji barista",
  });

  await userEvent.type(screen.getByLabelText("Nama kategori"), "Internet");
  await userEvent.click(
    screen.getByRole("button", { name: "Tambah kategori" }),
  );
  await screen.findByText("Internet sudah ditambahkan.");
  expect(sentTo("POST /api/expense-categories")).toEqual({ name: "Internet" });
});
