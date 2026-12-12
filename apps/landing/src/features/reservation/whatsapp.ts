import { site } from "@/config/site";
import { formatLongDate } from "./schedule";
import type { Reservation } from "./types";

export function reservationMessage(reservation: Reservation): string {
  const lines = [
    `Halo ${site.name}, saya mau reservasi.`,
    "",
    `Nama: ${reservation.name}`,
    `Tanggal: ${formatLongDate(reservation.date)}`,
    `Jam: ${reservation.time} WIB`,
  ];
  if (reservation.note) {
    lines.push(`Catatan: ${reservation.note}`);
  }
  return lines.join("\n");
}

/** Opens a chat with the café, with the message already typed in. */
export function whatsappLink(reservation: Reservation): string {
  const text = encodeURIComponent(reservationMessage(reservation));
  return `https://wa.me/${site.whatsapp}?text=${text}`;
}
