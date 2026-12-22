import { useEffect, useState } from "react";

const HOUR = 3_600_000;

const dates = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" });

/**
 * The date that an order or a cash count is for, such as "2026-12-20". A new day
 * starts at 04.00 in the café, so a night that goes on after midnight still
 * counts for the evening before.
 */
export const dayOf = (moment: Date) =>
  dates.format(moment.getTime() - 4 * HOUR);

/** The day of the café now. It changes by itself at 04.00. */
export function useToday(): string {
  const [today, setToday] = useState(() => dayOf(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(dayOf(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}
