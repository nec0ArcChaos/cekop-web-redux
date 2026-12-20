import { site } from "@/config/site";
import type { Reservation } from "./types";

/** A chat with the café. */
export const chatLink = `https://wa.me/${site.whatsapp}`;

export function reservationMessage(reservation: Reservation): string {
  return [
    `Halo ${site.name}, saya mau reservasi sesi curhat.`,
    "",
    `Nama: ${reservation.name}`,
    `Nomor WhatsApp: ${reservation.whatsapp}`,
    `Alamat: ${reservation.address}`,
    "",
    "Perasaan saya hari ini:",
    reservation.story,
  ].join("\n");
}

/** Opens a chat with the café, with the message already typed in. */
export function whatsappLink(reservation: Reservation): string {
  const text = encodeURIComponent(reservationMessage(reservation));
  return `${chatLink}?text=${text}`;
}
