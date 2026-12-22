import {
  api,
  call,
  type CashierKeyInput,
  type SalesCancellation,
  type SalesFile,
} from "@cerita-kopi/api";
import { queryOptions, useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";

/** The start of the keys below, for loading everything again at once. */
const salesKey = ["sales"];

/** Someone else can import the same day on another device. */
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

/**
 * Checks each file on its own, so that a mistake in one does not hide what the
 * others would do. Nothing is saved.
 */
export function usePreviewSales() {
  return useMutation({
    mutationFn: (files: SalesFile[]) =>
      Promise.allSettled(
        files.map((file) =>
          call(
            api.POST("/sales/import", {
              body: { days: [file], dryRun: true },
            }),
          ),
        ),
      ),
  });
}

/** Saves the files, all of them or none. */
export function useImportSales() {
  return useMutation({
    mutationFn: (files: SalesFile[]) =>
      call(api.POST("/sales/import", { body: { days: files } })),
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

const keysKey = ["cashier-keys"];

/** The POS tablets whose files can be imported. Only owners see them. */
export const keysQuery = queryOptions({
  queryKey: keysKey,
  queryFn: () => call(api.GET("/cashier-keys")),
});

export function useAddKey() {
  return useMutation({
    mutationFn: (body: CashierKeyInput) =>
      call(api.POST("/cashier-keys", { body })),
    ...useRefresh(keysKey),
  });
}

export function useRemoveKey(id: number) {
  return useMutation({
    mutationFn: () =>
      call(api.DELETE("/cashier-keys/{id}", { params: { path: { id } } })),
    ...useRefresh(keysKey),
  });
}
