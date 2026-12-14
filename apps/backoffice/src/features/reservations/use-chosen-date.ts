import { useSearchParams } from "react-router";
import { isDate } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";

/** The date in the address, or today if there is none. */
export function useChosenDate(): string {
  const today = useToday();
  const [search] = useSearchParams();
  const date = search.get("tanggal") ?? "";
  return isDate(date) ? date : today;
}

/** The page with all reservations, opened on a date. */
export const pageOn = (date: string) => `/reservasi?tanggal=${date}`;
