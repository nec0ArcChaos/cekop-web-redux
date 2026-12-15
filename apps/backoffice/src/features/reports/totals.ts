import type { DayTotal } from "@cerita-kopi/api";
import type { Bucket } from "./periods.ts";

export type BucketTotal = Bucket & {
  total: number;
  quantity: number;
  /** Days of which someone filled in what was sold. */
  recorded: number;
  /** Days that are over, but nobody filled in, while the café was open. */
  missing: string[];
  /** Whether the café was closed on all of its days that have passed. */
  closed: boolean;
  /** Whether today is part of it. */
  current: boolean;
  /** Whether it has not begun yet. */
  future: boolean;
};

/**
 * Days before anyone filled in anything are not missing: the records start
 * there. Today is not over yet.
 */
export function isMissing(
  day: DayTotal,
  firstDay: string | undefined,
  today: string,
) {
  const { date, recorded, closed } = day;
  return (
    firstDay !== undefined &&
    date >= firstDay &&
    date < today &&
    !recorded &&
    !closed
  );
}

/** Adds up the days that each bucket covers. */
export function totalsOf(
  buckets: Bucket[],
  days: DayTotal[],
  firstDay: string | undefined,
  today: string,
): BucketTotal[] {
  return buckets.map((bucket) => {
    const covered = days.filter(
      ({ date }) => date >= bucket.first && date <= bucket.last,
    );
    return {
      ...bucket,
      total: sumOf(covered, "total"),
      quantity: sumOf(covered, "quantity"),
      recorded: covered.filter((day) => day.recorded).length,
      missing: covered
        .filter((day) => isMissing(day, firstDay, today))
        .map(({ date }) => date),
      closed: covered.length > 0 && covered.every((day) => day.closed),
      current: bucket.first <= today && today <= bucket.last,
      future: bucket.first > today,
    };
  });
}

function sumOf(days: DayTotal[], key: "total" | "quantity") {
  return days.reduce((sum, day) => sum + day[key], 0);
}
