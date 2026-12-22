import type { Preparation, ReservationInput } from "@cerita-kopi/api";
import { splitCodes } from "./items.ts";
import { readSession } from "./sessions.ts";

/** The names of the fields about the customer. */
export type ReservationField =
  "session" | "name" | "address" | "whatsapp" | "story";

/** The names of the fields that the staff fill in to confirm. */
export type PreparationField = "bartenderId" | "items";

/** Some fields are only in the form when they are needed. */
type Values<Field extends string> = Partial<Record<Field, string>>;

export function readReservation({
  session = "",
  name = "",
  address = "",
  whatsapp = "",
  story = "",
}: Values<ReservationField>): ReservationInput {
  return { ...readSession(session), name, address, whatsapp, story };
}

export function readPreparation({
  bartenderId,
  items = "",
}: Values<PreparationField>): Preparation {
  return { bartenderId: Number(bartenderId), items: splitCodes(items) };
}
