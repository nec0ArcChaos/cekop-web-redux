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

const longDays = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "UTC",
});

const shortDays = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const startOf = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year, month - 1, date);
};

/** "Senin, 21 Desember 2026" for "2026-12-21". */
export const formatDay = (day: string) => longDays.format(startOf(day));

/** "21 Des 2026" */
export const formatShortDay = (day: string) => shortDays.format(startOf(day));

/** Whether a text, such as part of an address, is a day like "2026-12-21". */
export const isDay = (text: string | undefined): text is string =>
  /^\d{4}-\d{2}-\d{2}$/.test(text ?? "");
