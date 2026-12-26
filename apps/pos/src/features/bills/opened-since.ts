import { dayOf } from "../../lib/day.ts";
import { formatMoment, formatTime } from "../../lib/moments.ts";
import type { Bill } from "./bill.ts";

/** "14.02", with the date if the bill is not from today. */
export const openedSince = ({ openedAt, day }: Bill): string =>
  day === dayOf(new Date()) ? formatTime(openedAt) : formatMoment(openedAt);
