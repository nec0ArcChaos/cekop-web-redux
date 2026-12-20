import type { ReservationDay } from "@cerita-kopi/api";

/** How many sessions of the day are taken. */
export const takenSessions = ({ sessions }: ReservationDay) =>
  sessions.filter(({ taken }) => taken).length;

/** Says how full a day is, and whether the café is closed. */
export function describeDay(day: ReservationDay) {
  const full = describeSessions(day);
  if (!day.closed) return full;
  const why = day.reason ? `Tutup (${day.reason})` : "Tutup";
  return day.taken > 0 ? `${why}, ${full}` : why;
}

/** A day without sessions can still have a reservation from before. */
function describeSessions(day: ReservationDay) {
  const { sessions, taken } = day;
  if (sessions.length > 0) {
    return `${takenSessions(day)} dari ${sessions.length} sesi terisi`;
  }
  return taken > 0 ? `${taken} reservasi` : "Tidak ada sesi";
}
