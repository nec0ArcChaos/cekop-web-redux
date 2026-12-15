import type { Calendar } from "./gateway";
import { bookableDates, openTimes } from "./schedule";

/** A date in the form, and the times that can still be chosen on it. */
export type Day = {
  date: string;
  /** "over" once the last time of the day has started. */
  status: "open" | "full" | "closed" | "over";
  times: string[];
};

/** The gateway's days, without the times that have started since it answered. */
export function daysOfCalendar(calendar: Calendar, now: number): Day[] {
  return calendar.days.map(({ date, status, times }): Day => {
    const left = openTimes(times, date, now);
    const over = status === "open" && left.length === 0;
    return { date, status: over ? "over" : status, times: left };
  });
}

/** Without the gateway, every day offers every time that has not started yet. */
export function daysOfSchedule(
  times: readonly string[],
  count: number,
  now: number,
): Day[] {
  return bookableDates(times, count, now).map((date): Day => ({
    date,
    status: "open",
    times: openTimes(times, date, now),
  }));
}
