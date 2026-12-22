import type { Book, Format } from "./format.ts";

export type SummaryKey =
  | "day"
  | "orders"
  | "total"
  | "discount"
  | "cash"
  | "qris"
  | "cancelled"
  | "cancelledTotal"
  | "opening"
  | "closing"
  | "key"
  | "signature";

export type SoldKey = "code" | "name" | "price" | "quantity" | "total";

/** The sales of one day, from the POS to the back office. */
export const salesBook: Book = {
  title: "Penjualan",
  file: "penjualan",
  about: [
    "Penjualan satu hari di kasir. Impor file ini di back office.",
    "File dari kasir punya tanda tangan. Kalau angkanya diubah, back office menolak filenya. Penjualan yang dicatat tanpa kasir diisi sendiri, dengan Kode kunci dan Tanda tangan dikosongkan.",
  ],
};

export const summaryFormat: Format<SummaryKey> = {
  title: "Ringkasan",
  file: "penjualan",
  about: ["Satu baris untuk hari itu."],
  columns: [
    {
      key: "day",
      header: "Tanggal",
      kind: "date",
      required: true,
      width: 12,
      note: "Hari kafe berganti jam 04.00, jadi penjualan lewat tengah malam masih masuk hari sebelumnya.",
    },
    {
      key: "orders",
      header: "Pesanan",
      kind: "count",
      width: 9,
      note: "Berapa pesanan yang dibayar, tanpa yang dibatalkan.",
    },
    {
      key: "total",
      header: "Total",
      kind: "money",
      required: true,
      width: 12,
      note: "Yang dibayar pelanggan, sesudah diskon.",
    },
    {
      key: "discount",
      header: "Diskon",
      kind: "money",
      width: 10,
      note: "Jumlah semua diskon.",
    },
    {
      key: "cash",
      header: "Tunai",
      kind: "money",
      width: 12,
      note: "Bagian dari total yang dibayar tunai.",
    },
    {
      key: "qris",
      header: "QRIS",
      kind: "money",
      width: 12,
      note: "Bagian dari total yang dibayar dengan QRIS.",
    },
    {
      key: "cancelled",
      header: "Dibatalkan",
      kind: "count",
      width: 11,
      note: "Berapa pesanan yang dibatalkan.",
    },
    {
      key: "cancelledTotal",
      header: "Total dibatalkan",
      kind: "money",
      width: 15,
      note: "Total pesanan yang dibatalkan. Tidak termasuk di Total.",
    },
    {
      key: "opening",
      header: "Uang awal",
      kind: "money",
      width: 12,
      note: "Uang di laci sebelum ada penjualan. Kosong kalau tidak dihitung.",
    },
    {
      key: "closing",
      header: "Uang tutup",
      kind: "money",
      width: 12,
      note: "Uang di laci waktu kafe tutup. Kosong kalau tidak dihitung.",
    },
    {
      key: "key",
      header: "Kode kunci",
      kind: "text",
      width: 21,
      note: "Kunci kasir yang menandatangani file ini.",
    },
    {
      key: "signature",
      header: "Tanda tangan",
      kind: "text",
      width: 30,
      note: "Dibuat oleh kasir dari angka-angka di file ini.",
    },
  ],
};

export const soldFormat: Format<SoldKey> = {
  title: "Terjual",
  file: "penjualan",
  about: [
    "Satu baris untuk setiap menu yang terjual. Menu yang terjual dengan dua harga punya dua baris.",
  ],
  columns: [
    {
      key: "code",
      header: "Kode",
      kind: "text",
      required: true,
      width: 10,
      note: "Kode menu dari back office, misalnya M-0012.",
    },
    {
      key: "name",
      header: "Menu",
      kind: "text",
      width: 30,
      note: "Nama menunya, hanya untuk dibaca. Back office mencari menunya dengan kode.",
    },
    {
      key: "price",
      header: "Harga",
      kind: "money",
      required: true,
      width: 12,
      note: "Harga satu porsi waktu itu, sebelum diskon.",
    },
    {
      key: "quantity",
      header: "Jumlah",
      kind: "count",
      required: true,
      width: 9,
      note: "Berapa porsi yang terjual.",
    },
    {
      key: "total",
      header: "Total",
      kind: "money",
      width: 12,
      note: "Harga kali jumlah, hanya untuk dibaca.",
    },
  ],
};

/** What a signature covers. Names are left out, because only codes count. */
export type SignedSales = {
  day: string;
  orders: number;
  total: number;
  discount: number;
  cash: number;
  qris: number;
  cancelled: number;
  cancelledTotal: number;
  opening?: number;
  closing?: number;
  key: string;
  items: { code: string; price: number; quantity: number }[];
};

/**
 * The text that the POS signs and the back office checks. Both have to make it
 * in exactly the same way, so it only has whole numbers, and the items in a fixed
 * order: by code, then by price, with the same code and price added up.
 */
export function signedText(sales: SignedSales): string {
  const items = new Map<string, SignedSales["items"][number]>();
  for (const { code, price, quantity } of sales.items) {
    const key = `${code} ${price}`;
    const same = items.get(key);
    items.set(key, { code, price, quantity: quantity + (same?.quantity ?? 0) });
  }
  const sorted = [...items.values()].sort(
    (a, b) =>
      (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) || a.price - b.price,
  );
  const number = (value: number | undefined) =>
    value === undefined ? "-" : String(value);
  return [
    "cerita-kopi penjualan 1",
    `tanggal ${sales.day}`,
    `pesanan ${sales.orders}`,
    `total ${sales.total}`,
    `diskon ${sales.discount}`,
    `tunai ${sales.cash}`,
    `qris ${sales.qris}`,
    `dibatalkan ${sales.cancelled}`,
    `total-dibatalkan ${sales.cancelledTotal}`,
    `uang-awal ${number(sales.opening)}`,
    `uang-tutup ${number(sales.closing)}`,
    `kunci ${sales.key}`,
    ...sorted.map(
      ({ code, price, quantity }) => `menu ${code} ${quantity} ${price}`,
    ),
  ].join("\n");
}
