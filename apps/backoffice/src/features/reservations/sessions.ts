import type { ReservationDay } from "@cerita-kopi/api";

const HOUR = 60 * 60 * 1000;

/** "19.00–22.00". Times are written with a dot in Indonesian. */
export const formatSession = (time: string, end: string) =>
  `${time.replace(":", ".")}–${end.replace(":", ".")}`;

/** A form chooses a session in one field, as "2026-12-25 19:00". */
export const sessionValue = (date: string, time: string) => `${date} ${time}`;

export function readSession(value: string) {
  const [date = "", time = ""] = value.split(" ");
  return { date, time };
}

/**
 * The session that a request from the website would get now: the first free
 * one on a day that is not closed, which starts at least the notice later. The
 * server does the same in nextSession, in internal/reservations/schedule.go.
 */
export function firstFreeSession(
  days: ReservationDay[],
  notice: number,
  now = Date.now(),
): string | undefined {
  for (const { date, sessions, closed } of days) {
    if (closed) continue;
    const free = sessions.find(
      ({ time, taken }) => !taken && startOf(date, time) >= now + notice * HOUR,
    );
    if (free) return sessionValue(date, free.time);
  }
}

/** WIB is UTC+7 all year. */
const startOf = (date: string, time: string) =>
  Date.parse(`${date}T${time}:00+07:00`);
