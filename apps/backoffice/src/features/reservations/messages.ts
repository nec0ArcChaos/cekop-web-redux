import type { Reservation } from "@cerita-kopi/api";
import { formatLongDate } from "../../lib/dates.ts";
import { formatRupiah } from "../../lib/money.ts";

/** What the customer should hear now, or nothing if the status says it all. */
export function messageFor(reservation: Reservation): string | undefined {
  const { status, name, date, time, delivery, menu, total } = reservation;
  const schedule = `${formatLongDate(date)}, jam ${time} WIB`;

  const price = total > 0 ? ` Totalnya ${formatRupiah(total)}.` : "";

  switch (status) {
    case "confirmed":
      return delivery
        ? `Halo ${name}, pesananmu di Cerita Kopi sudah dikonfirmasi: ${schedule}. Kami siapkan ${menu} dan antar ke alamatmu.${price} Terima kasih sudah bercerita!`
        : `Halo ${name}, sesi curhatmu di Cerita Kopi sudah dikonfirmasi: ${schedule}. Kami siapkan ${menu} untukmu. Sampai ketemu!`;
    case "on_the_way":
      return `Halo ${name}, pesananmu dari Cerita Kopi sedang di jalan. Selamat menikmati!`;
    case "declined":
      return `Halo ${name}, terima kasih sudah bercerita ke Cerita Kopi. Maaf, kami belum bisa menerima reservasimu untuk ${schedule}. Semoga lain kali bisa, ya.`;
  }
}

/**
 * Opens WhatsApp with that message, if the number is known. Browsers may block
 * this, so the page also has a button for it.
 */
export function openChat(reservation: Reservation) {
  const message = messageFor(reservation);
  if (!reservation.whatsapp || !message) return;
  window.open(chatLink(reservation.whatsapp, message), "_blank", "noopener");
}

/** Opens a chat. Nothing is sent until someone presses send in WhatsApp. */
export function chatLink(whatsapp: string, message?: string): string {
  const chat = `https://wa.me/${whatsapp}`;
  return message ? `${chat}?text=${encodeURIComponent(message)}` : chat;
}

/** "+62 812-3456-7890". Numbers from other countries stay in one piece. */
export function formatPhone(whatsapp: string): string {
  if (!whatsapp) return "";
  return `+${whatsapp}`.replace(/^\+62(\d{3})(\d{4})(\d+)$/, "+62 $1-$2-$3");
}
