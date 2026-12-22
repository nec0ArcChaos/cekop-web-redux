import { useQuery } from "@tanstack/react-query";
import { countsQuery } from "../cash/counts.ts";
import { ordersQuery } from "../history/orders.ts";
import { reportOf } from "./day-report.ts";

export function useDayReport(day: string) {
  const orders = useQuery(ordersQuery(day));
  const counts = useQuery(countsQuery(day));
  return {
    report:
      orders.data && counts.data
        ? reportOf(day, orders.data, counts.data)
        : undefined,
    empty: orders.data?.length === 0 && counts.data?.length === 0,
    error: orders.error ?? counts.error,
  };
}
