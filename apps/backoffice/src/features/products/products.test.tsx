import type { Category, Product, User } from "@cerita-kopi/api";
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

const latte: Product = {
  id: 3,
  version: 4,
  name: "Latte",
  active: true,
  variants: [
    { id: 31, code: "M-0031", name: "Panas", price: 20_000, soldOut: false },
    { id: 32, code: "M-0032", name: "Dingin", price: 22_000, soldOut: false },
  ],
};
const soldOutIced: Product = {
  ...latte,
  variants: [latte.variants[0], { ...latte.variants[1], soldOut: true }],
};
const tubruk: Product = {
  id: 5,
  version: 1,
  name: "Tubruk",
  active: true,
  variants: [
    { id: 51, code: "M-0051", name: "", price: 12_000, soldOut: true },
  ],
};
const bread: Product = {
  id: 8,
  version: 1,
  name: "Roti bakar",
  active: true,
  variants: [
    { id: 81, code: "M-0081", name: "Cokelat", price: 0, soldOut: false },
    { id: 82, code: "M-0082", name: "Keju", price: 15_000, soldOut: false },
  ],
};
const mocha: Product = {
  id: 4,
  version: 2,
  name: "Mocha",
  active: false,
  variants: [
    { id: 41, code: "M-0041", name: "", price: 25_000, soldOut: true },
  ],
};

/** What the server answers if the café has these products. */
function menuWith(...coffee: Product[]): { body: Category[] } {
  return {
    body: [
      { id: 1, name: "Kopi", products: coffee },
      { id: 2, name: "Non-kopi", products: [] },
      { id: 3, name: "Makanan", products: [bread] },
    ],
  };
}

/** Manages products, but not what they cost. */
const lina: User = {
  ...sari,
  id: 9,
  name: "Lina",
  username: "lina",
  permissions: ["products"],
};

beforeEach(() => {
  answer("GET /api/menu", menuWith(soldOutIced, mocha, tubruk));
});

afterEach(() => {
  vi.useRealTimers();
});

const button = (name: string) => screen.findByRole("button", { name });
const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });

/** The titles and rows on the page, from top to bottom. */
async function listed() {
  await heading("Kopi");
  const found = screen.getByRole("main").querySelectorAll("h2, li");
  // The space in a price is one that does not break.
  return [...found].map(({ textContent }) =>
    textContent.replace(/\s+/g, " ").trim(),
  );
}

/** A variant in the form, counted from 1. */
async function variant(number: number) {
  const group = { name: `Varian ${number}` };
  return within(await screen.findByRole("group", group));
}

test("shows every employee what the café sells", async () => {
  openPage("/", { ...sari, permissions: [] });
  await userEvent.click(await screen.findByRole("link", { name: "Produk" }));

  expect(await listed()).toEqual([
    "Kopi",
    "LattePanas: Rp 20.000 Dingin: Rp 22.000 Habis",
    "TubrukRp 12.000 Habis",
    "Makanan",
    "Roti bakarCokelat: Belum ada harga Keju: Rp 15.000",
    "Menu dalam Excel",
  ]);
  expect(screen.queryByRole("link", { name: "Tambah" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Kategori" })).toBeNull();
});

test("lists separately what the café no longer sells", async () => {
  openPage("/produk", lina);
  expect((await listed()).slice(-3, -1)).toEqual([
    "Tidak dijual lagi",
    "MochaRp 25.000",
  ]);
});

test("says so if the café sells nothing", async () => {
  answer("GET /api/menu", {
    body: [{ id: 1, name: "Kopi", products: [mocha] }],
  });
  openPage("/produk", sari);
  await screen.findByText("Belum ada produk.");
  expect(screen.queryByText("Mocha")).toBeNull();
});

test("lets every employee say what is sold out", async () => {
  answer("GET /api/menu", menuWith(latte));
  openPage("/produk/3", { ...sari, permissions: [] });
  const iced = (await button("Tandai habis Dingin")).closest("li")!;
  expect(iced.textContent).not.toContain("Habis");

  const message = "Varian ini sudah dihapus.";
  refuse("PUT /api/variants/32/sold-out", 404, message);
  await userEvent.click(await button("Tandai habis Dingin"));
  await within(iced).findByText(message);

  answer("PUT /api/variants/32/sold-out", { status: 204 });
  answer("GET /api/menu", menuWith(soldOutIced));
  await userEvent.click(await button("Tandai habis Dingin"));
  await within(iced).findByText("Habis");
  expect(sentTo("PUT /api/variants/32/sold-out")).toEqual({ soldOut: true });

  answer("GET /api/menu", menuWith(latte));
  await userEvent.click(await button("Sudah ada lagi Dingin"));
  await button("Tandai habis Dingin");
  expect(sentTo("PUT /api/variants/32/sold-out")).toEqual({ soldOut: false });
  expect(within(iced).queryByText("Habis")).toBeNull();

  // Only managers can do more than that.
  expect(screen.queryByRole("link", { name: "Ubah" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Berhenti menjual" })).toBeNull();
});

test("shows by itself what someone else says is sold out", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  answer("GET /api/menu", menuWith(latte));
  openPage("/produk", sari);
  await heading("Kopi");
  expect(screen.queryByText("Habis")).toBeNull();

  answer("GET /api/menu", menuWith(soldOutIced));
  await vi.advanceTimersByTimeAsync(30_000);
  await screen.findByText("Habis");
});

test("adds one product after another", async () => {
  openPage("/produk", dika);
  await userEvent.click(await screen.findByRole("link", { name: "Tambah" }));
  await userEvent.click(await button("Tambah produk"));
  expect(screen.getAllByText("Wajib diisi.")).toHaveLength(3);
  expect(requestCount("POST /api/products")).toBe(0);

  const message = "Sudah ada produk dengan nama ini.";
  refuse("POST /api/products", 422, message, [{ name: "name", message }]);
  await userEvent.type(field("Nama"), "Latte");
  await userEvent.selectOptions(screen.getByLabelText("Kategori"), "Makanan");
  await userEvent.type(field("Harga"), "18.000");
  await userEvent.click(await button("Tambah produk"));
  await screen.findByText(message);

  answer("POST /api/products", { status: 204 });
  await userEvent.clear(field("Nama"));
  await userEvent.type(field("Nama"), "Donat");
  await userEvent.click(await button("Tambah produk"));
  await screen.findByText("Donat sudah ditambahkan.");
  expect(sentTo("POST /api/products")).toEqual({
    name: "Donat",
    categoryId: 3,
    variants: [{ name: "", price: 18_000 }],
  });

  expect([field("Nama").value, field("Harga").value]).toEqual(["", ""]);
  expect(document.activeElement).toBe(field("Nama"));
  await userEvent.keyboard("Pisang goreng");
  await userEvent.type(field("Harga"), "15000{Enter}");
  await screen.findByText("Pisang goreng sudah ditambahkan.");
  expect(sentTo("POST /api/products")).toEqual({
    name: "Pisang goreng",
    categoryId: 3,
    variants: [{ name: "", price: 15_000 }],
  });
});

test("asks for the names of the variants if there is a choice", async () => {
  answer("POST /api/products", { status: 204 });
  openPage("/produk/baru", dika);
  await userEvent.type(
    await screen.findByRole("textbox", { name: "Nama" }),
    "Americano",
  );
  await userEvent.selectOptions(screen.getByLabelText("Kategori"), "Kopi");
  await userEvent.type(field("Harga"), "15000");
  expect(screen.queryByRole("textbox", { name: "Nama varian" })).toBeNull();

  await userEvent.click(await button("Tambah varian"));
  await userEvent.keyboard("Panas");
  expect((await variant(1)).getByDisplayValue("Panas")).toBeTruthy();
  expect((await variant(1)).getByDisplayValue("15000")).toBeTruthy();
  await userEvent.click(await button("Tambah varian"));
  await userEvent.keyboard("Dingin");
  expect((await variant(2)).getByDisplayValue("Dingin")).toBeTruthy();

  // What is wrong with a variant is not about the one that takes its place.
  await userEvent.click(await button("Tambah produk"));
  expect((await variant(2)).getAllByText("Wajib diisi.")).toHaveLength(1);
  await userEvent.click(await button("Hapus Varian 2"));
  expect(screen.queryByText("Wajib diisi.")).toBeNull();

  const second = await variant(2);
  await userEvent.type(second.getByLabelText("Nama varian"), "Es");
  await userEvent.type(second.getByLabelText("Harga"), "17000");
  await userEvent.click(await button("Tambah produk"));
  await screen.findByText("Americano sudah ditambahkan.");
  expect(sentTo("POST /api/products")).toEqual({
    name: "Americano",
    categoryId: 1,
    variants: [
      { name: "Panas", price: 15_000 },
      { name: "Es", price: 17_000 },
    ],
  });
});

test("changes a product and its variants", async () => {
  openPage("/produk/3", dika);
  await userEvent.click(await screen.findByRole("link", { name: "Ubah" }));
  await userEvent.type(
    await screen.findByRole("textbox", { name: "Nama" }),
    " susu",
  );
  await userEvent.selectOptions(screen.getByLabelText("Kategori"), "Non-kopi");
  await userEvent.click(await button("Hapus Varian 1"));
  expect(field("Harga").value).toBe("22000");
  expect(screen.queryByRole("group")).toBeNull();
  await userEvent.click(await button("Tambah varian"));
  expect((await variant(1)).getByDisplayValue("Dingin")).toBeTruthy();
  await userEvent.keyboard("dingin");
  await userEvent.type((await variant(2)).getByLabelText("Harga"), "28000");

  const message = "Nama ini sudah dipakai varian lain.";
  const name = "variants[1].name";
  refuse("PUT /api/products/3", 422, message, [{ name, message }]);
  await userEvent.click(await button("Simpan"));
  await (await variant(2)).findByText(message);

  answer("PUT /api/products/3", { status: 204 });
  answer("GET /api/menu", menuWith({ ...latte, name: "Latte susu" }));
  await userEvent.keyboard(" besar");
  await userEvent.click(await button("Simpan"));
  await heading("Latte susu");
  expect(sentTo("PUT /api/products/3")).toEqual({
    version: 4,
    name: "Latte susu",
    categoryId: 2,
    variants: [
      { id: 32, name: "Dingin", price: 22_000 },
      { name: "dingin besar", price: 28_000 },
    ],
  });
});

test("does not undo what someone else has changed", async () => {
  openPage("/produk/3/ubah", dika);
  const save = await button("Simpan");
  const message = "Produk ini baru saja diubah orang lain.";
  refuse("PUT /api/products/3", 409, message);
  answer("GET /api/menu", menuWith({ ...latte, version: 5 }));

  // The form still has what was there before, so this is refused every time.
  for (const attempt of [1, 2]) {
    await userEvent.click(save);
    await expect.poll(() => requestCount("GET /api/menu")).toBe(attempt + 1);
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(sentTo("PUT /api/products/3")).toMatchObject({ version: 4 });
  }
});

test("leaves the prices to whoever may set them", async () => {
  openPage("/produk/3/ubah", lina);
  await screen.findByText(/^Harganya diisi oleh karyawan/);
  expect(screen.queryByLabelText("Harga")).toBeNull();

  answer("PUT /api/products/3", { status: 204 });
  await userEvent.click(await button("Simpan"));
  await heading("Latte");
  expect(sentTo("PUT /api/products/3")).toEqual({
    version: 4,
    name: "Latte",
    categoryId: 1,
    variants: [
      { id: 31, name: "Panas" },
      { id: 32, name: "Dingin" },
    ],
  });
});

test("takes a product off the menu and puts it back", async () => {
  answer("PUT /api/products/5/active", { status: 204 });
  openPage("/produk/5", lina);
  await button("Sudah ada lagi");

  answer("GET /api/menu", menuWith({ ...tubruk, active: false }));
  await userEvent.click(await button("Berhenti menjual"));
  await screen.findByText("Tubruk tidak dijual lagi.");
  await screen.findByText("Kopi, tidak dijual lagi");
  expect(sentTo("PUT /api/products/5/active")).toEqual({ active: false });
  expect(screen.queryByText("Habis")).toBeNull();
  expect(screen.queryByRole("button", { name: "Sudah ada lagi" })).toBeNull();

  answer("GET /api/menu", menuWith(tubruk));
  await userEvent.click(await button("Jual lagi"));
  await screen.findByText("Tubruk dijual lagi.");
  expect(sentTo("PUT /api/products/5/active")).toEqual({ active: true });
});

test("needs a category before there can be products", async () => {
  answer("GET /api/menu", { body: [] });
  openPage("/produk", dika);
  await screen.findByText("Belum ada produk.");

  await userEvent.click(screen.getByRole("link", { name: "Tambah" }));
  await userEvent.click(
    await screen.findByRole("link", { name: "Tambah kategori" }),
  );
  await heading("Tambah kategori");
});

test("says so if a product does not exist", async () => {
  openPage("/produk/99", dika);
  await heading("Produk tidak ditemukan");
});

test.each(["/produk/baru", "/produk/3/ubah"])(
  "keeps %s closed for others",
  async (path) => {
    openPage(path, sari);
    await heading("Kamu belum punya akses ke halaman ini");
  },
);
