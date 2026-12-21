import type { Format } from "./format.ts";

export type MenuKey =
  "code" | "category" | "product" | "variant" | "price" | "active";

/** The menu, from the back office to the POS, and back for changes. */
export const menuFormat: Format<MenuKey> = {
  title: "Menu",
  file: "menu",
  about: [
    "Satu baris untuk setiap menu yang bisa dipilih di kasir. Produk dengan beberapa varian, misalnya Panas dan Dingin, punya satu baris per varian.",
    "Back office yang menentukan menu dan harga. Ubah di back office atau di file ini, impor di back office, lalu unduh lagi untuk kasir.",
  ],
  columns: [
    {
      key: "code",
      header: "Kode",
      kind: "text",
      width: 10,
      note: "Dibuat oleh back office, misalnya M-0012, dan tidak pernah berubah. Kosongkan untuk menu baru. Jangan diubah atau dipakai dua kali.",
    },
    {
      key: "category",
      header: "Kategori",
      kind: "text",
      required: true,
      width: 16,
      note: "Misalnya Kopi atau Makanan. Kategori yang belum ada dibuat otomatis.",
    },
    {
      key: "product",
      header: "Produk",
      kind: "text",
      required: true,
      width: 30,
      note: "Nama menunya.",
    },
    {
      key: "variant",
      header: "Varian",
      kind: "text",
      width: 14,
      note: "Misalnya Panas atau Dingin. Kosongkan kalau produknya cuma satu macam.",
    },
    {
      key: "price",
      header: "Harga",
      kind: "money",
      required: true,
      width: 12,
      note: "Harga satu porsi. 0 kalau harganya belum ditentukan, dan menu itu belum bisa dijual.",
    },
    {
      key: "active",
      header: "Dijual",
      kind: "yesNo",
      required: true,
      width: 8,
      note: "Menu yang tidak dijual lagi tidak muncul di kasir. Semua varian satu produk diisi sama.",
    },
  ],
};
