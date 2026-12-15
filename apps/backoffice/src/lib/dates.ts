const DAY = 24 * 60 * 60 * 1000;
const WIB_OFFSET = 7 * 60 * 60 * 1000;

const isoDate = (moment: number) =>
  new Date(moment).toISOString().slice(0, "2026-12-19".length);

/**
 * Today's date in the café, for example "2026-12-19". WIB is UTC+7 all year, so
 * this is right on every device, whatever its time zone is.
 */
export const today = () => isoDate(Date.now() + WIB_OFFSET);

export const addDays = (date: string, days: number) =>
  isoDate(Date.parse(date) + days * DAY);

export const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / DAY;

/** Whether it is a date that exists, such as one from an address. */
export const isDate = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) &&
  !Number.isNaN(Date.parse(text)) &&
  addDays(text, 0) === text;

/** Months are written like "2026-12". */
export const monthOf = (date: string) => date.slice(0, "2026-12".length);

export function addMonths(month: string, months: number): string {
  const date = new Date(month);
  date.setUTCMonth(date.getUTCMonth() + months);
  return monthOf(date.toISOString());
}

export const firstDayOf = (month: string) => `${month}-01`;

/** Weeks start on Monday. */
export const mondayOf = (date: string) =>
  addDays(date, -((new Date(date).getUTCDay() + 6) % 7));

export const lastDayOf = (month: string) =>
  addDays(firstDayOf(addMonths(month, 1)), -1);

function dateFormat(options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "UTC" });
}

const longDate = dateFormat({
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const shortDate = dateFormat({
  weekday: "short",
  day: "numeric",
  month: "short",
});
const dateOnly = dateFormat({ day: "numeric", month: "long", year: "numeric" });
const dayAndMonth = dateFormat({ day: "numeric", month: "short" });
const weekday = dateFormat({ weekday: "short" });
const monthAndYear = dateFormat({ month: "long", year: "numeric" });
const shortMonth = dateFormat({ month: "short" });

/** "Sabtu, 19 Desember 2026" */
export const formatLongDate = (date: string) => longDate.format(new Date(date));

/** "Sab, 19 Des" */
export const formatShortDate = (date: string) =>
  shortDate.format(new Date(date));

/** What people call a date, if it is today or yesterday. */
export const nameOfDate = (date: string, today: string): string | undefined =>
  ["Hari ini", "Kemarin"][daysBetween(date, today)];

/** "19 Des jam 22:14", in the café, for a moment such as 2026-12-19T15:14:00Z. */
export function formatMoment(moment: string): string {
  const local = new Date(Date.parse(moment) + WIB_OFFSET);
  const time = local
    .toISOString()
    .slice("2026-12-19T".length, -":00.000Z".length);
  return `${dayAndMonth.format(local)} jam ${time}`;
}

/** "20–28 Maret 2027", or a long date if it is only one day. */
export const formatPeriod = (first: string, last: string) =>
  first === last
    ? formatLongDate(first)
    : dateOnly.formatRange(new Date(first), new Date(last));

/** "19 Des" */
export const formatDayAndMonth = (date: string) =>
  dayAndMonth.format(new Date(date));

/** "Desember 2026", for a month such as "2026-12". */
export const formatMonth = (month: string) =>
  monthAndYear.format(new Date(month));

/** "Des" */
export const formatShortMonth = (month: string) =>
  shortMonth.format(new Date(month));

/** "Sab" */
export const formatWeekday = (date: string) => weekday.format(new Date(date));

/** "Desember 2026", or both months when the dates span two. */
export const formatMonths = (first: string, last: string) =>
  monthAndYear.formatRange(new Date(first), new Date(last));
