import type { ReservationDay } from "@cerita-kopi/api";

/** Says how full a day is, and whether the café is closed. */
export function describeDay({ taken, places, closed, reason }: ReservationDay) {
  const full = `${taken} dari ${places} tempat terisi`;
  if (!closed) return full;
  const why = reason ? `Tutup (${reason})` : "Tutup";
  return taken > 0 ? `${why}, ${full}` : why;
}
