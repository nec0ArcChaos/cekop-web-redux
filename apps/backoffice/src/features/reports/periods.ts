import {
  addDays,
  addMonths,
  daysBetween,
  firstDayOf,
  formatDayAndMonth,
  formatMonth,
  formatPeriod,
  formatShortDate,
  formatShortMonth,
  isDate,
  lastDayOf,
  mondayOf,
  monthOf,
} from "../../lib/dates.ts";

/** What one bar of the graph stands for. The words are in the address. */
export type Grouping = "hari" | "minggu" | "bulan";

export const groupings: Grouping[] = ["hari", "minggu", "bulan"];

/** A day, a week or a month in the graph. */
export type Bucket = {
  first: string;
  last: string;
  /** Such as "8–14 Desember 2026". */
  name: string;
  /** Under the bar. Missing where it would be too crowded. */
  label?: string;
  /** A label that is left out where the graph is narrow. */
  minor?: boolean;
};

export type Period = {
  grouping: Grouping;
  /** How the address writes it: "2026-12", the last Monday, or "2026". */
  key: string;
  first: string;
  last: string;
  title: string;
  buckets: Bucket[];
};

/** A day per bar shows a month, a week per bar these weeks, a month a year. */
const weeks = 12;

/** The period that includes today. */
function currentKey(grouping: Grouping, today: string): string {
  if (grouping === "hari") return monthOf(today);
  if (grouping === "minggu") return mondayOf(today);
  return today.slice(0, "2026".length);
}

/** Something else in the address, or a period that has not begun, is now. */
function checkedKey(grouping: Grouping, key: string, today: string) {
  const now = currentKey(grouping, today);
  const valid =
    grouping === "hari"
      ? isDate(firstDayOf(key))
      : grouping === "minggu"
        ? isDate(key)
        : /^\d{4}$/.test(key);
  if (!valid) return now;
  const found = grouping === "minggu" ? mondayOf(key) : key;
  return found < now ? found : now;
}

export function periodOf(
  grouping: Grouping,
  key: string,
  today: string,
): Period {
  const checked = checkedKey(grouping, key, today);
  if (grouping === "hari") return monthPeriod(checked);
  if (grouping === "minggu") return weekPeriod(checked);
  return yearPeriod(checked);
}

function monthPeriod(month: string): Period {
  const first = firstDayOf(month);
  const last = lastDayOf(month);
  const buckets = datesFrom(first, daysBetween(first, last) + 1, 1).map(
    (date, i) => ({
      first: date,
      last: date,
      name: formatShortDate(date),
      label: i % 7 === 0 ? String(i + 1) : undefined,
    }),
  );
  return {
    grouping: "hari",
    key: month,
    first,
    last,
    title: formatMonth(month),
    buckets,
  };
}

function weekPeriod(lastMonday: string): Period {
  const first = addDays(lastMonday, -7 * (weeks - 1));
  const last = addDays(lastMonday, 6);
  const buckets = datesFrom(first, weeks, 7).map((monday, i) => ({
    first: monday,
    last: addDays(monday, 6),
    name: formatPeriod(monday, addDays(monday, 6)),
    // Counted from the end, so that the last week always has one.
    label: (weeks - 1 - i) % 3 === 0 ? formatDayAndMonth(monday) : undefined,
  }));
  return {
    grouping: "minggu",
    key: lastMonday,
    first,
    last,
    title: formatPeriod(first, last),
    buckets,
  };
}

function yearPeriod(year: string): Period {
  const buckets = Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(`${year}-01`, i);
    return {
      first: firstDayOf(month),
      last: lastDayOf(month),
      name: formatMonth(month),
      label: formatShortMonth(month),
      minor: i % 2 === 1,
    };
  });
  return {
    grouping: "bulan",
    key: year,
    first: `${year}-01-01`,
    last: `${year}-12-31`,
    title: year,
    buckets,
  };
}

function datesFrom(first: string, count: number, step: number) {
  return Array.from({ length: count }, (_, i) => addDays(first, i * step));
}

function shiftKey({ grouping, key }: Period, step: number): string {
  if (grouping === "hari") return addMonths(key, step);
  if (grouping === "minggu") return addDays(key, step * 7 * weeks);
  return String(Number(key) + step);
}

/** The one before, or after with 1. Undefined if it has not begun yet. */
export function keyNextTo(period: Period, step: -1 | 1, today: string) {
  const next = shiftKey(period, step);
  return next > currentKey(period.grouping, today) ? undefined : next;
}

/** From one day to another, both included. */
export type Span = { from: string; to: string };

/**
 * What has passed of a period, and the same number of days at the start of the
 * period before it. So half a month is compared with half a month.
 */
export function spansOf(period: Period, today: string) {
  const to = period.last < today ? period.last : today;
  const current = { from: period.first, to };
  const before = periodOf(period.grouping, shiftKey(period, -1), today);
  const end = addDays(before.first, daysBetween(period.first, to));
  const previous = {
    from: before.first,
    to: end < before.last ? end : before.last,
  };
  return { current, previous };
}
