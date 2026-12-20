import {
  api,
  call,
  type OrderCancellation,
  type SalesCancellation,
  type SalesInput,
} from "@cerita-kopi/api";
import { queryOptions, useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";

/** The start of the keys below, for loading everything again at once. */
const salesKey = ["sales"];

/** Someone else can fill in the same day on another device. */
const refetchInterval = 30_000;

/** How much was sold on each day, until and including the last one. */
export const daysQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: [...salesKey, "days", from, to],
    queryFn: () => call(api.GET("/sales", { params: { query: { from, to } } })),
    refetchInterval,
  });

/** What was sold on one day. */
export const dayQuery = (date: string) =>
  queryOptions({
    queryKey: [...salesKey, "date", date],
    queryFn: () =>
      call(api.GET("/sales/{date}", { params: { path: { date } } })),
    refetchInterval,
  });

export function useSaveSales(date: string) {
  return useMutation({
    mutationFn: (body: SalesInput) =>
      call(api.PUT("/sales/{date}", { params: { path: { date } }, body })),
    ...useRefresh(salesKey),
  });
}

export function useCancelSales(date: string) {
  return useMutation({
    mutationFn: (body: SalesCancellation) =>
      call(
        api.PUT("/sales/{date}/cancellation", {
          params: { path: { date } },
          body,
        }),
      ),
    ...useRefresh(salesKey),
  });
}

export function useCancelOrder(id: string) {
  return useMutation({
    mutationFn: (body: OrderCancellation) =>
      call(
        api.PUT("/orders/{id}/cancellation", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(salesKey),
  });
}
