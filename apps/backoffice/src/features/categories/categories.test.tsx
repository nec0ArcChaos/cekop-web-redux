import type { Category, Product } from "@cerita-kopi/api";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { dika, heading, openPage, sari } from "../../test/app.tsx";
import { answer, refuse, sentTo } from "@cerita-kopi/ui/test/server.ts";

const mocha: Product = {
  id: 4,
  version: 2,
  name: "Mocha",
  active: false,
  variants: [
    { id: 41, code: "M-0041", name: "", price: 25_000, soldOut: false },
  ],
};
const coffee: Category = { id: 1, name: "Kopi", products: [mocha] };
const food: Category = { id: 3, name: "Makanan", products: [] };

beforeEach(() => {
  answer("GET /api/menu", { body: [coffee, food] });
});

const button = (name: string) => screen.findByRole("button", { name });

async function listed() {
  const rows = await screen.findAllByRole("link", { name: /produk$/ });
  return rows.map((row) => row.textContent);
}

test("adds a category", async () => {
  openPage("/produk", dika);
  await userEvent.click(await screen.findByRole("link", { name: "Kategori" }));
  expect(await listed()).toEqual(["Kopi1 produk", "Makanan0 produk"]);

  await userEvent.click(screen.getByRole("link", { name: "Tambah" }));
  await userEvent.click(await button("Tambah kategori"));
  expect(screen.getByText("Wajib diisi.")).toBeTruthy();

  const message = "Nama ini sudah dipakai.";
  refuse("POST /api/categories", 422, message, [{ name: "name", message }]);
  await userEvent.type(screen.getByLabelText("Nama"), "Kopi");
  await userEvent.click(await button("Tambah kategori"));
  await screen.findByText(message);

  answer("POST /api/categories", { status: 204 });
  const added: Category = { id: 4, name: "Kopi botol", products: [] };
  answer("GET /api/menu", { body: [coffee, food, added] });
  await userEvent.type(screen.getByLabelText("Nama"), " botol");
  await userEvent.click(await button("Tambah kategori"));
  await heading("Kategori");
  await expect.poll(listed).toContain("Kopi botol0 produk");
  expect(sentTo("POST /api/categories")).toEqual({ name: "Kopi botol" });
});

test("gives a category another name", async () => {
  openPage("/produk/kategori/3", dika);
  const name = await screen.findByLabelText<HTMLInputElement>("Nama");
  expect(name.value).toBe("Makanan");

  answer("PUT /api/categories/3", { status: 204 });
  const changed = { ...food, name: "Makanan ringan" };
  answer("GET /api/menu", { body: [coffee, changed] });
  await userEvent.type(name, " ringan");
  await userEvent.click(await button("Simpan"));
  await heading("Makanan ringan");
  await screen.findByText("Perubahan sudah disimpan.");
  expect(sentTo("PUT /api/categories/3")).toEqual({ name: "Makanan ringan" });
});

test("deletes a category without products", async () => {
  openPage("/produk/kategori/3", dika);
  const message = "Masih ada produk di kategori ini.";
  refuse("DELETE /api/categories/3", 409, message);
  await userEvent.click(await button("Hapus kategori"));
  expect((await screen.findByRole("alert")).textContent).toBe(message);

  answer("DELETE /api/categories/3", { status: 204 });
  answer("GET /api/menu", { body: [coffee] });
  await userEvent.click(await button("Hapus kategori"));
  await heading("Kategori");
  await expect.poll(listed).toEqual(["Kopi1 produk"]);
});

test("keeps a category that has products", async () => {
  openPage("/produk/kategori/1", dika);
  await screen.findByText(/^Ada 1 produk di kategori ini/);
  expect(screen.queryByRole("button", { name: "Hapus kategori" })).toBeNull();
});

test("says so if a category does not exist", async () => {
  openPage("/produk/kategori/99", dika);
  await heading("Kategori tidak ditemukan");
});

test("stays closed for others", async () => {
  openPage("/produk/kategori", sari);
  await heading("Kamu belum punya akses ke halaman ini");
});
