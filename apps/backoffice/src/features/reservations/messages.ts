import type { Reservation, ReservationMessages } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatLongDate } from "../../lib/dates.ts";
import { formatSession } from "./sessions.ts";

/** What the customer should hear now. Empty if there is nothing to say. */
export function messageFor(
  reservation: Reservation,
  messages: ReservationMessages,
): string {
  switch (reservation.status) {
    case "confirmed":
      return fillIn(messages.confirmed, reservation);
    case "on_the_way":
      return fillIn(messages.onTheWay, reservation);
    case "declined":
      return fillIn(messages.declined, reservation);
    default:
      return "";
  }
}

type Details = Pick<
  Reservation,
  | "name"
  | "whatsapp"
  | "address"
  | "story"
  | "date"
  | "time"
  | "end"
  | "menu"
  | "price"
>;

/** Replaces what is between braces. The server refuses any other names. */
export function fillIn(text: string, details: Details): string {
  const { name, whatsapp, address, story, date, time, end, menu, price } =
    details;
  const values: Record<string, string> = {
    "{nama}": name,
    "{nomor}": formatPhone(whatsapp),
    "{alamat}": address,
    "{cerita}": story,
    "{tanggal}": formatLongDate(date),
    "{jam}": formatSession(time, end),
    "{menu}": menu,
    "{harga}": formatRupiah(price),
  };
  return text.replace(/{\w+}/g, (found) => values[found] ?? found);
}

/**
 * Opens WhatsApp with that message, if the number is known. Browsers may block
 * this, so the page also has a button for it.
 */
export function openChat(
  reservation: Reservation,
  messages: ReservationMessages,
) {
  const message = messageFor(reservation, messages);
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
