import { dayOf } from "../../lib/day.ts";
import { formatMoment, formatTime } from "../../lib/moments.ts";
import type { Bill } from "./bill.ts";

/** "Open bill sejak 14.02, oleh Sari". With the date if it is not from today. */
export function openedLine({ openedAt, openedBy, day }: Bill): string {
  const today = day === dayOf(new Date());
  const since = today ? formatTime(openedAt) : formatMoment(openedAt);
  return `Open bill sejak ${since}, oleh ${openedBy.name}`;
}
