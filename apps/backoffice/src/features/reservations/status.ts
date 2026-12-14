import type { Reservation } from "@cerita-kopi/api";

export type Status = Reservation["status"];

export const statusLabels: Record<Status, string> = {
  waiting: "Menunggu",
  confirmed: "Dikonfirmasi",
  on_the_way: "Sedang diantar",
  done: "Selesai",
  no_show: "Tidak datang",
  declined: "Ditolak",
  cancelled: "Dibatalkan",
};

/** What the button says that changes the status into this one. */
export const statusActions: Record<Status, string> = {
  waiting: "Kembalikan ke Menunggu",
  confirmed: "Kembalikan ke Dikonfirmasi",
  on_the_way: "Sedang diantar",
  done: "Selesai",
  no_show: "Tidak datang",
  declined: "Tolak",
  cancelled: "Batalkan",
};
