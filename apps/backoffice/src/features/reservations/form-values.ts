import type { Preparation, ReservationInput } from "@cerita-kopi/api";

/** The names of the fields about the customer. */
export type ReservationField =
  "date" | "time" | "name" | "way" | "address" | "whatsapp" | "story";

/** The names of the fields that the staff fill in to confirm. */
export type PreparationField = "bartenderId" | "menu" | "total";

/** Some fields are only in the form when they are needed. */
type Values<Field extends string> = Partial<Record<Field, string>>;

export function readReservation({
  date = "",
  time = "",
  name = "",
  way,
  address = "",
  whatsapp = "",
  story = "",
}: Values<ReservationField>): ReservationInput {
  const delivery = way === "delivery";
  return { date, time, name, delivery, address, whatsapp, story };
}

export function readPreparation({
  bartenderId,
  menu = "",
  total = "",
}: Values<PreparationField>): Preparation {
  return { bartenderId: Number(bartenderId), menu, total: readRupiah(total) };
}

/** People also write 25.000, or Rp 25.000,00. */
export function readRupiah(text: string): number {
  return Number(text.trim().replace(/,\d\d$|\D/g, ""));
}
