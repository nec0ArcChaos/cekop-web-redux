import type { Permission, Role } from "@cerita-kopi/api";

const texts: Record<Permission, { label: string; hint: string }> = {
  reservations: {
    label: "Reservasi",
    hint: "Baca cerita pelanggan, konfirmasi reservasinya, dan kirim pesan lewat WhatsApp.",
  },
  reservation_settings: {
    label: "Pengaturan reservasi",
    hint: "Atur jam, jumlah tempat, hari tutup, dan isi pesannya. Adanya di halaman Reservasi, jadi centang itu juga.",
  },
  products: {
    label: "Produk",
    hint: "Tambah dan ubah produk dan kategorinya. Semua karyawan sudah bisa melihat menu dan menandai yang habis.",
  },
  prices: {
    label: "Harga produk",
    hint: "Atur harganya. Adanya di formulir produk, jadi centang Produk juga.",
  },
  sales: {
    label: "Penjualan",
    hint: "Lihat penjualan hari ini dan kemarin, dan impor file penjualan dari kasir.",
  },
  sales_reports: {
    label: "Laporan penjualan",
    hint: "Buka laporan dan pemasukan semua hari. Untuk mengimpor hari yang lama dan membatalkan yang salah, centang Penjualan juga.",
  },
  stock: {
    label: "Stok",
    hint: "Atur bahan yang dibeli kafe dan resep batch-nya.",
  },
  finance: {
    label: "Keuangan",
    hint: "Catat dan impor pengeluaran. Juga impor penjualan yang diisi manual, tanpa kasir: untuk itu centang Penjualan juga.",
  },
  employees: {
    label: "Karyawan",
    hint: "Tambah, ubah, dan nonaktifkan karyawan, kecuali yang aksesnya lebih luas, seperti pemilik.",
  },
};

/** What a role can be allowed to do, in the order above. */
export const permissionOptions = (Object.keys(texts) as Permission[]).map(
  (value) => ({ value, ...texts[value] }),
);

/** Says in a few words what a role may do. */
export function describeAccess({ owner, permissions }: Role): string {
  if (owner) return "Semua akses";
  const labels = permissionOptions
    .filter(({ value }) => permissions.includes(value))
    .map(({ label }) => label);
  return labels.length > 0 ? `Akses: ${labels.join(", ")}` : "Belum ada akses";
}
