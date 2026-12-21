import type {
  Category,
  DaySales,
  DayTotal,
  Order,
  POSSales,
  Sale,
  User,
} from "@cerita-kopi/api";
import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import {
  answer,
  refuse,
  requestCount,
  sentTo,
} from "@cerita-kopi/ui/test/server.ts";

/** Fills in what was sold, and can do nothing else. */
const lina: User = {
  ...sari,
  id: 9,
  name: "Lina",
  username: "lina",
  permissions: ["sales"],
};

const variant = (id: number, name: string, price: number) => ({
  id,
  code: `M-${String(id).padStart(4, "0")}`,
  name,
  price,
  soldOut: false,
});
const latte = {
  id: 3,
  version: 1,
  name: "Latte",
  active: true,
  variants: [variant(31, "Panas", 20_000), variant(32, "Dingin", 22_000)],
};
const menu: Category[] = [
  {
    id: 1,
    name: "Kopi",
    products: [
      latte,
      {
        ...latte,
        id: 4,
        name: "Mocha",
        active: false,
        variants: [variant(41, "", 24_000)],
      },
      { ...latte, id: 6, name: "V60", variants: [variant(61, "", 0)] },
    ],
  },
  { id: 2, name: "Non-kopi", products: [] },
  {
    id: 3,
    name: "Makanan",
    products: [
      { ...latte, id: 8, name: "Donat", variants: [variant(81, "", 8_000)] },
    ],
  },
];

const soldLatte = (
  variantId: number,
  variant: string,
  quantity: number,
  price: number,
) => ({ variantId, product: "Latte", variant, quantity, price });

/** The hot one was cheaper then, and the small one is no longer on the menu. */
const sale: Sale = {
  id: 70,
  items: [
    soldLatte(32, "Dingin", 5, 22_000),
    soldLatte(31, "Panas", 3, 19_000),
    soldLatte(33, "Kecil", 1, 15_000),
  ],
  quantity: 9,
  total: 182_000,
  savedBy: "Lina",
  savedAt: "2026-12-14T15:05:09.123Z",
};

const empty: DaySales = {
  date: "2026-12-14",
  version: 0,
  orders: [],
  cashCounts: [],
  cancelled: [],
};
const recorded: DaySales = { ...empty, version: 1, sale };

const unrecorded = (date: string): DayTotal => ({
  date,
  recorded: false,
  closed: false,
  quantity: 0,
  total: 0,
  discount: 0,
  cash: 0,
  qris: 0,
});
const total = (date: string, quantity: number, total: number): DayTotal => ({
  ...unrecorded(date),
  recorded: true,
  quantity,
  total,
});

beforeEach(() => {
  // It is Monday evening in the café.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T15:00:00Z") });
  answer("GET /api/menu", { body: menu });
  answer("GET /api/sales?from=2026-12-13&to=2026-12-14", {
    body: [total("2026-12-13", 1024, 18_500_000), unrecorded("2026-12-14")],
  });
  answer("GET /api/sales/2026-12-14", { body: empty });
});

afterEach(() => {
  vi.useRealTimers();
});

const button = (name: string) => screen.findByRole("button", { name });
const link = (name: string | RegExp) => screen.findByRole("link", { name });
const field = (name: string) =>
  screen.findByRole<HTMLInputElement>("textbox", { name });

/** On the list. The menu of the app has a page with that name as well. */
const today = () => link(/^Hari ini.*diisi$/);

/** The space in a price is one that does not break. */
const textOf = ({ textContent }: Element) => textContent.replace(/\s/g, " ");

/** The rows of the lists on the page, from top to bottom. */
async function listed() {
  const page = within(await screen.findByRole("main"));
  return (await page.findAllByRole("listitem")).map(textOf);
}

async function soldItems() {
  const rows = within(await screen.findByRole("table")).getAllByRole("row");
  return rows.map(({ children }) => [...children].map(textOf).join(" | "));
}

test("shows today and yesterday to whoever fills them in", async () => {
  const recent = [
    "Hari iniSen, 14 DesBelum diisi",
    "KemarinMin, 13 Des1.024 terjualRp 18.500.000",
  ];
  openPage("/", lina);
  await heading("Penjualan");
  expect(await listed()).toEqual(recent);

  await userEvent.click(await link("Penjualan"));
  await screen.findByText(/^Pesanan dari kasir masuk sendiri/);
  expect(await listed()).toEqual(recent);
  expect(screen.queryByRole("navigation", { name: "Bulan" })).toBeNull();
});

test("shows every day of a month to whoever sees the reports", async () => {
  answer("GET /api/sales?from=2026-12-01&to=2026-12-14", {
    body: [
      total("2026-12-11", 20, 400_000),
      { ...unrecorded("2026-12-12"), closed: true },
      { ...total("2026-12-13", 1024, 18_500_000), closed: true },
      unrecorded("2026-12-14"),
    ],
  });
  answer("GET /api/sales?from=2026-11-01&to=2026-11-30", {
    body: [unrecorded("2026-11-29"), total("2026-11-30", 2, 44_000)],
  });
  openPage("/penjualan", dika);
  expect(await listed()).toEqual([
    "Hari iniSen, 14 DesBelum diisi",
    "KemarinMin, 13 Des1.024 terjualRp 18.500.000",
    "Sab, 12 DesTutup",
    "Jum, 11 Des20 terjualRp 400.000",
  ]);
  expect(screen.getByText("Rp 18.900.000")).toBeTruthy();
  expect(screen.getByText("1.044 terjual")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Bulan berikutnya" })).toBeNull();

  await userEvent.click(await link("Bulan sebelumnya"));
  await screen.findByText("November 2026");
  await expect
    .poll(listed)
    .toEqual(["Sen, 30 Nov2 terjualRp 44.000", "Min, 29 NovBelum diisi"]);

  await userEvent.click(await link("Bulan berikutnya"));
  await screen.findByText("Desember 2026");
});

test("fills in a day", async () => {
  openPage("/penjualan", lina);
  await userEvent.click(await today());
  await heading("Isi penjualan");
  await screen.findByText("Hari ini, Senin, 14 Desember 2026");
  expect(await listed()).toEqual([
    "Latte, PanasRp 20.000",
    "Latte, DinginRp 22.000",
    "V60Belum ada harga",
    "DonatRp 8.000",
    "MochaRp 24.000",
  ]);
  expect(screen.queryByRole("textbox", { name: "V60" })).toBeNull();

  // Enter goes on with the next one, and only saves from the button.
  await userEvent.type(await field("Latte, Panas"), "3{Enter}");
  await userEvent.keyboard("1.000 cup{Enter}{Enter}");
  expect((await field("Latte, Dingin")).value).toBe("1000");
  expect(document.activeElement).toBe(await button("Simpan"));
  await screen.findByText("1.003 terjual");
  await screen.findByText("Rp 22.060.000");
  expect(requestCount("PUT /api/sales/2026-12-14")).toBe(0);

  answer("PUT /api/sales/2026-12-14", { status: 204 });
  answer("GET /api/sales/2026-12-14", { body: recorded });
  await userEvent.keyboard("{Enter}");
  await heading("Senin, 14 Desember 2026");
  expect(sentTo("PUT /api/sales/2026-12-14")).toEqual({
    version: 0,
    items: [
      { variantId: 31, quantity: 3 },
      { variantId: 32, quantity: 1000 },
    ],
  });
});

test("shows what was sold on a day, and corrects it", async () => {
  answer("GET /api/sales/2026-12-14", { body: recorded });
  openPage("/penjualan/2026-12-14", lina);
  await screen.findByText("Disimpan oleh Lina, 14 Des jam 22:05");
  expect(await soldItems()).toEqual([
    "Menu | Terjual | Total",
    "Latte, DinginRp 22.000 | 5 | Rp 110.000",
    "Latte, PanasRp 19.000 | 3 | Rp 57.000",
    "Latte, KecilRp 15.000 | 1 | Rp 15.000",
    "Jumlah | 9 | Rp 182.000",
  ]);
  expect(screen.queryByText("Batalkan penjualan")).toBeNull();

  await userEvent.click(await link("Ubah"));
  await heading("Ubah penjualan");
  expect(await listed()).toEqual([
    "Latte, PanasRp 19.000",
    "Latte, DinginRp 22.000",
    "V60Belum ada harga",
    "DonatRp 8.000",
    "MochaRp 24.000",
    "Latte, KecilRp 15.000",
  ]);
  expect(screen.getByRole("group").hasAttribute("open")).toBe(true);

  // What was there is selected, so a new number takes its place.
  await userEvent.click(await field("Latte, Panas"));
  await userEvent.keyboard("4");
  await userEvent.clear(await field("Latte, Dingin"));
  await userEvent.type(await field("Mocha"), "2");
  answer("PUT /api/sales/2026-12-14", { status: 204 });
  await userEvent.click(await button("Simpan"));
  await heading("Senin, 14 Desember 2026");
  expect(sentTo("PUT /api/sales/2026-12-14")).toEqual({
    version: 1,
    items: [
      { variantId: 31, quantity: 4 },
      { variantId: 41, quantity: 2 },
      { variantId: 33, quantity: 1 },
    ],
  });
});

test("keeps what was filled in until it is saved", async () => {
  openPage("/penjualan", lina);
  const menu = within(await screen.findByRole("navigation", { name: "Menu" }));
  const leave = () =>
    userEvent.click(menu.getByRole("link", { name: "Penjualan" }));
  const open = async () => userEvent.click(await today());
  const resumed = /^Lanjutkan angka yang tadi/;

  await open();
  await userEvent.type(await field("Donat"), "7");
  expect(screen.queryByText(resumed)).toBeNull();
  await leave();
  await open();
  await screen.findByText(resumed);
  expect((await field("Donat")).value).toBe("7");

  await userEvent.click(await button("Mulai dari awal"));
  expect((await field("Donat")).value).toBe("");
  expect(screen.queryByText(resumed)).toBeNull();

  // It no longer fits after someone else has filled in that day.
  await userEvent.type(await field("Donat"), "8");
  await leave();
  answer("GET /api/sales/2026-12-14", { body: recorded });
  await open();
  await heading("Ubah penjualan");
  expect((await field("Donat")).value).toBe("");
  expect(screen.queryByText(resumed)).toBeNull();

  answer("PUT /api/sales/2026-12-14", { status: 204 });
  await userEvent.type(await field("Donat"), "9");
  await userEvent.click(await button("Simpan"));
  await userEvent.click(await link("Ubah"));
  expect((await field("Donat")).value).toBe("");
});

test("does not undo what someone else has saved", async () => {
  openPage("/penjualan/2026-12-14/isi", lina);
  await userEvent.type(await field("Donat"), "7");
  const message = "Penjualan di tanggal ini baru saja diubah orang lain.";
  refuse("PUT /api/sales/2026-12-14", 409, message);
  answer("GET /api/sales/2026-12-14", { body: recorded });

  // The form still has what was there before, so this is refused every time.
  for (const attempt of [1, 2]) {
    await userEvent.click(await button("Simpan"));
    await expect
      .poll(() => requestCount("GET /api/sales/2026-12-14"))
      .toBe(attempt + 1);
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(sentTo("PUT /api/sales/2026-12-14")).toMatchObject({ version: 0 });
  }
  expect((await field("Donat")).value).toBe("7");
});

test("cancels what was filled in on the wrong date", async () => {
  answer("GET /api/sales/2026-12-14", { body: recorded });
  openPage("/penjualan/2026-12-14", dika);
  await userEvent.click(await button("Batalkan penjualan"));
  await screen.findByText("Wajib diisi.");

  const cancellation = {
    by: "Dika",
    at: "2026-12-14T23:30:00Z",
    reason: "Salah tanggal",
  };
  answer("PUT /api/sales/2026-12-14/cancellation", { status: 204 });
  answer("GET /api/sales/2026-12-14", {
    body: { ...empty, version: 2, cancelled: [{ ...sale, cancellation }] },
  });
  await userEvent.type(await field("Alasan"), "Salah tanggal{Enter}");
  await screen.findByText("Penjualannya sudah dibatalkan.");
  expect(sentTo("PUT /api/sales/2026-12-14/cancellation")).toEqual({
    version: 1,
    reason: "Salah tanggal",
  });

  await heading("Belum diisi");
  await heading("Dibatalkan");
  expect((await listed())[0]).toMatch(
    /^Salah tanggalDisimpan oleh Lina, 14 Des jam 22:05Dibatalkan oleh Dika, 15 Des jam 06:30/,
  );
  expect((await soldItems()).at(-1)).toBe("Jumlah | 9 | Rp 182.000");
  expect(
    screen.queryByRole("button", { name: "Batalkan penjualan" }),
  ).toBeNull();

  // The way back goes to the cancelled one, because it is on no other page.
  await userEvent.click(await link("Isi penjualan"));
  expect((await field("Latte, Panas")).value).toBe("");
  await userEvent.click(await link("Sen, 14 Des"));
  await heading("Dibatalkan");
});

test("says so if nothing was sold", async () => {
  const nothing = { ...sale, items: [], quantity: 0, total: 0 };
  answer("GET /api/sales/2026-12-14", { body: { ...recorded, sale: nothing } });
  openPage("/penjualan/2026-12-14", lina);
  await screen.findByText("Tidak ada yang terjual.");
});

test("shows by itself what someone else fills in", async () => {
  vi.useRealTimers();
  vi.useFakeTimers({
    shouldAdvanceTime: true,
    now: new Date("2026-12-14T15:00:00Z"),
  });
  openPage("/penjualan/2026-12-14", lina);
  await heading("Belum diisi");

  answer("GET /api/sales/2026-12-14", { body: recorded });
  await vi.advanceTimersByTimeAsync(30_000);
  await heading("Terjual");
});

test("explains why a day cannot be opened", async () => {
  const message = "Kamu cuma bisa membuka penjualan hari ini dan kemarin.";
  refuse("GET /api/sales/2026-12-01", 403, message);
  openPage("/penjualan/2026-12-01", lina);
  await heading("Penjualan tidak bisa dibuka");
  expect(screen.getByText(message)).toBeTruthy();
});

test("says so if the address has no date", async () => {
  refuse("GET /api/sales/besok", 422, "Ada isian yang belum benar.");
  openPage("/penjualan/besok", lina);
  await screen.findByText("Alamatnya mungkin salah ketik.");
});

test("needs a menu before anything can be sold", async () => {
  answer("GET /api/menu", { body: [{ id: 1, name: "Kopi", products: [] }] });
  openPage("/penjualan/2026-12-14/isi", lina);
  await heading("Isi menu dulu");
  expect(screen.queryByRole("button", { name: "Simpan" })).toBeNull();
});

test.each(["/penjualan", "/penjualan/2026-12-14", "/penjualan/2026-12-14/isi"])(
  "keeps %s closed for others",
  async (path) => {
    openPage(path, sari);
    await heading("Kamu belum punya akses ke halaman ini");
  },
);

const orders: Order[] = [
  {
    id: "0193e1a0-0000-7000-8000-000000000002",
    number: 2,
    madeBy: "Sari",
    madeAt: "2026-12-14T05:30:00Z",
    customerName: "Rina",
    service: "takeaway",
    items: [
      soldLatte(32, "Dingin", 1, 22_000),
      soldLatte(31, "Panas", 1, 20_000),
    ],
    discount: 4_200,
    discountPercent: 10,
    total: 37_800,
    payment: "qris",
  },
];

const pos: POSSales = {
  items: [
    soldLatte(32, "Dingin", 2, 22_000),
    soldLatte(31, "Panas", 1, 20_000),
    soldLatte(31, "Panas", 1, 19_000),
  ],
  quantity: 4,
  total: 74_000,
  discount: 9_000,
  cash: 39_800,
  qris: 34_200,
  orders: 1,
};

const orderRow = () =>
  within(
    screen
      .getByRole("heading", { name: "Pesanan" })
      .closest("section") as HTMLElement,
  ).getByRole("listitem");

test("shows what the POS recorded, which nobody has to fill in", async () => {
  answer("GET /api/sales/2026-12-14", { body: { ...empty, pos, orders } });
  openPage("/penjualan/2026-12-14/isi", dika);
  await heading("Senin, 14 Desember 2026");
  expect(
    screen.getByText(/pesanan dari kasir/).textContent.replace(/\s/g, " "),
  ).toBe("1 pesanan dari kasir. Tunai Rp 39.800, QRIS Rp 34.200.");
  expect(screen.getAllByRole("row").slice(-3).map(textOf)).toEqual([
    "Jumlah4Rp 83.000",
    "Diskon−Rp 9.000",
    "PemasukanRp 74.000",
  ]);
  expect(textOf(orderRow())).toBe(
    "Nomor 2, Rina14 Des jam 12:30, oleh SariBawa pulang, QRISRp 37.800" +
      "1 × Latte, Dingin1 × Latte, PanasDiskon 10%: −Rp 4.200Batalkan nomor 2",
  );
  for (const name of ["Ubah", "Isi penjualan"])
    expect(screen.queryByRole("link", { name })).toBeNull();
});

test("shows whether the money in the drawer was right", async () => {
  const count = { note: "", by: "Sari", at: "2026-12-14T03:00:00Z" };
  const cash: Order = {
    ...orders[0],
    id: "0193e1a0-0000-7000-8000-000000000003",
    payment: "cash",
    total: 50_000,
  };
  const cashCounts: DaySales["cashCounts"] = [
    { ...count, id: "a", kind: "opening", amount: 20_000 },
    { ...count, id: "b", kind: "opening", amount: 200_000 },
  ];
  const body = { ...empty, pos, orders: [...orders, cash], cashCounts };
  answer("GET /api/sales/2026-12-14", { body });
  openPage("/penjualan/2026-12-14", dika);
  await heading("Kas");
  const section = () =>
    textOf(
      screen
        .getByRole("heading", { name: "Kas" })
        .closest("section") as HTMLElement,
    );
  expect(section()).toBe(
    "KasBelum dihitung waktu tutup." +
      "Uang awalRp 200.000Penjualan tunaiRp 50.000SeharusnyaRp 250.000" +
      "Hitungan yang sudah diganti:Uang awal14 Des jam 10:00, oleh SariRp 20.000",
  );

  cleanup();
  cashCounts.push({
    id: "c",
    kind: "closing",
    amount: 255_000,
    note: "Tip",
    by: "Lina",
    at: "2026-12-14T16:00:00Z",
  });
  openPage("/penjualan/2026-12-14", dika);
  await screen.findByText("Catatan: Tip");
  expect(section()).toContain(
    "Dihitung waktu tutup oleh Lina, 14 Des jam 23:00.",
  );
  expect(section()).toContain("DihitungRp 255.000SelisihLebih Rp 5.000");
});

test("says that a count by hand no longer counts", async () => {
  answer("GET /api/sales/2026-12-14", { body: { ...recorded, pos, orders } });
  openPage("/penjualan/2026-12-14", dika);
  await heading("Diisi dengan tangan");
  expect(screen.getByText(/^Tidak dihitung, karena/)).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Ubah" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Batalkan penjualan" }),
  ).toBeNull();
});

test("cancels an order", async () => {
  const route = `PUT /api/orders/${orders[0].id}/cancellation`;
  answer("GET /api/sales/2026-12-14", { body: { ...empty, pos, orders } });
  openPage("/penjualan/2026-12-14", dika);
  await userEvent.click(await button("Batalkan nomor 2"));
  await userEvent.click(await button("Batalkan pesanan"));
  await screen.findByText("Wajib diisi.");
  expect(requestCount(route)).toBe(0);

  refuse(route, 500, "Ada gangguan di server.");
  await userEvent.type(screen.getByLabelText("Alasan"), "Salah pesan");
  await userEvent.click(await button("Batalkan pesanan"));
  await screen.findByText("Ada gangguan di server.");

  answer(route, { status: 204 });
  const cancellation = {
    by: "Dika",
    at: "2026-12-14T15:00:00Z",
    reason: "Salah pesan",
  };
  // Nothing is left that counts, so it can be filled in by hand.
  answer("GET /api/sales/2026-12-14", {
    body: { ...empty, orders: [{ ...orders[0], cancellation }] },
  });
  await userEvent.click(await button("Batalkan pesanan"));
  await link("Isi penjualan");
  expect(sentTo(route)).toEqual({ reason: "Salah pesan" });
  expect(textOf(orderRow())).toContain(
    "Dibatalkan oleh Dika, 14 Des jam 22:00: Salah pesan",
  );
  expect(screen.queryByRole("button", { name: /^Batalkan/ })).toBeNull();
});

test("only lets whoever sees the reports cancel an order", async () => {
  answer("GET /api/sales/2026-12-14", { body: { ...empty, pos, orders } });
  openPage("/penjualan/2026-12-14", lina);
  await heading("Pesanan");
  expect(screen.queryByRole("button", { name: /^Batalkan/ })).toBeNull();
});
