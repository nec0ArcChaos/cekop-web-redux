import { useSearchParams } from "react-router";
import { firstDayOf, isDate, monthOf } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";

/** The month in the address, such as "2026-12". Otherwise it is this month. */
export function useChosenMonth(): string {
  const thisMonth = monthOf(useToday());
  const [search] = useSearchParams();
  const month = search.get("bulan") ?? "";
  return isDate(firstDayOf(month)) && month < thisMonth ? month : thisMonth;
}

/** The page with the sales of every day, opened on a month. */
export const pageOfMonth = (month: string) => `/penjualan?bulan=${month}`;
