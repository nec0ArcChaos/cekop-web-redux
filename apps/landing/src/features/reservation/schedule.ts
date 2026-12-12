const DAY = 24 * 60 * 60 * 1000;
const WIB_OFFSET = 7 * 60 * 60 * 1000;

// WIB is UTC+7 all year. Shifting the clock and then reading it as UTC gives
// the café's date and time, whatever time zone the visitor's device uses.
function wibTimestamp(now: number): string {
  return new Date(now + WIB_OFFSET).toISOString();
}

function wibDate(now: number): string {
  return wibTimestamp(now).slice(0, "2026-12-19".length);
}

/** The times on a date that have not started yet. */
export function openTimes(
  times: readonly string[],
  date: string,
  now: number,
): string[] {
  const currentMinute = wibTimestamp(now).slice(0, "2026-12-19T13:00".length);
  return times.filter((time) => `${date}T${time}` > currentMinute);
}

/** The next dates that can be booked. Skips today once its last time has passed. */
export function bookableDates(
  times: readonly string[],
  count: number,
  now: number,
): string[] {
  const todayIsOpen = openTimes(times, wibDate(now), now).length > 0;
  const start = todayIsOpen ? now : now + DAY;
  return Array.from({ length: count }, (_, i) => wibDate(start + i * DAY));
}

function dateFormat(options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "UTC" });
}

const longDate = dateFormat({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const weekday = dateFormat({ weekday: "short" });
const shortMonth = dateFormat({ month: "short" });
const monthAndYear = dateFormat({ month: "long", year: "numeric" });

/** "Sabtu, 19 Desember 2026" */
export const formatLongDate = (date: string) => longDate.format(new Date(date));

/** "Sab" */
export const formatWeekday = (date: string) => weekday.format(new Date(date));

/** "Des" */
export const formatShortMonth = (date: string) =>
  shortMonth.format(new Date(date));

/** "Desember 2026", or both months when the dates span two. */
export const formatMonths = (first: string, last: string) =>
  monthAndYear.formatRange(new Date(first), new Date(last));
