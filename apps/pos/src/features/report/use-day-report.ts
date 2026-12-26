import { useQuery } from "@tanstack/react-query";
import { useBills } from "../bills/use-bill.ts";
import { countsQuery } from "../cash/counts.ts";
import { ordersQuery } from "../history/orders.ts";
import { reportOf } from "./day-report.ts";

export function useDayReport(day: string) {
  const orders = useQuery(ordersQuery(day));
  const counts = useQuery(countsQuery(day));
  const bills = useBills(day);
  return {
    report:
      orders.data && counts.data && !bills.isPending
        ? reportOf(day, orders.data, counts.data, bills.cancelled)
        : undefined,
    empty: orders.data?.length === 0 && counts.data?.length === 0,
    openBills: bills.open,
    error: orders.error ?? counts.error ?? bills.error,
  };
}
