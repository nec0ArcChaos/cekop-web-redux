import {
  addDays,
  addMonths,
  firstDayOf,
  formatLongDate,
  formatMonth,
  formatShortDate,
  formatShortMonth,
  isDate,
  lastDayOf,
  monthOf,
} from "../../lib/dates.ts";

export const views = ["hari", "bulan", "tahun"] as const;

/** One day, one month with a bar per day, or one year with a bar per month. */
export type View = (typeof views)[number];

/** A bar of the graph. */
export type Slot = {
  first: string;
  label?: string;
  /** Left out where the graph is narrow. */
  minor?: boolean;
  /** For the numbers of the bar and the table. */
  name: string;
};

export type Shown = {
  view: View;
  /** In the address, such as "2026-12" for a month. */
  key: string;
  title: string;
  /** What the server is asked for. The last day is today at the latest. */
  from: string;
  to: string;
  step: "day" | "month";
  /** Every day or month, also the ones still to come. Empty for one day. */
  slots: Slot[];
  previous: string;
  /** Missing where it would be in the future. */
  next?: string;
};

/** What a view shows for the key in the address, or for today without one. */
export function shownOf(view: View, key: string, today: string): Shown {
  if (view === "hari") {
    const date = isDate(key) && key < today ? key : today;
    return {
      view,
      key: date,
      title: formatLongDate(date),
      from: date,
      to: date,
      step: "day",
      slots: [],
      previous: addDays(date, -1),
      next: date < today ? addDays(date, 1) : undefined,
    };
  }
  if (view === "bulan") {
    const thisMonth = monthOf(today);
    const month = isDate(firstDayOf(key)) && key < thisMonth ? key : thisMonth;
    const last = lastDayOf(month);
    const days = Number(last.slice(-2));
    return {
      view,
      key: month,
      title: formatMonth(month),
      from: firstDayOf(month),
      to: last < today ? last : today,
      step: "day",
      slots: Array.from({ length: days }, (_, i) => {
        const first = addDays(firstDayOf(month), i);
        return {
          first,
          label: i % 7 === 0 ? String(i + 1) : undefined,
          name: formatShortDate(first),
        };
      }),
      previous: addMonths(month, -1),
      next: month < thisMonth ? addMonths(month, 1) : undefined,
    };
  }
  const thisYear = today.slice(0, 4);
  const year = /^\d{4}$/.test(key) && key < thisYear ? key : thisYear;
  const last = `${year}-12-31`;
  return {
    view,
    key: year,
    title: year,
    from: `${year}-01-01`,
    to: last < today ? last : today,
    step: "month",
    slots: Array.from({ length: 12 }, (_, i) => {
      const month = addMonths(`${year}-01`, i);
      return {
        first: firstDayOf(month),
        label: formatShortMonth(month),
        minor: i % 2 === 1,
        name: formatMonth(month),
      };
    }),
    previous: String(Number(year) - 1),
    next: year < thisYear ? String(Number(year) + 1) : undefined,
  };
}

export const pageOf = (view: View, key?: string) =>
  `/keuangan?lihat=${view}${key ? `&periode=${key}` : ""}`;
