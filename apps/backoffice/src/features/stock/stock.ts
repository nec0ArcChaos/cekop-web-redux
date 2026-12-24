import {
  api,
  call,
  type BatchEdit,
  type BatchInput,
  type IngredientEdit,
  type IngredientInput,
  type StockPurchaseCancellation,
  type StockPurchaseInput,
} from "@cerita-kopi/api";
import { queryOptions, useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";

/**
 * The start of every key below. An ingredient says which batches use it, and
 * a purchase changes what is left, so everything is loaded again after any
 * change.
 */
const stockKey = ["stock"];

/** By name, also the ones that are switched off. */
export const ingredientsQuery = queryOptions({
  queryKey: [...stockKey, "ingredients"],
  queryFn: () => call(api.GET("/ingredients")),
});

/** By name, with their recipes, also the ones that are switched off. */
export const batchesQuery = queryOptions({
  queryKey: [...stockKey, "batches"],
  queryFn: () => call(api.GET("/batches")),
});

/** What is left of every ingredient today, by name, and what it is worth. */
export const stockQuery = queryOptions({
  queryKey: [...stockKey, "levels"],
  queryFn: () => call(api.GET("/stock")),
});

/** What changed the stock of an ingredient from one day to another. */
export const historyQuery = (id: number, from: string, to: string) =>
  queryOptions({
    queryKey: [...stockKey, "history", id, from, to],
    queryFn: () =>
      call(
        api.GET("/ingredients/{id}/history", {
          params: { path: { id }, query: { from, to } },
        }),
      ),
  });

/** What was bought from one day to another, the newest first. */
export const purchasesQuery = (from: string, to: string) =>
  queryOptions({
    queryKey: [...stockKey, "purchases", from, to],
    queryFn: () =>
      call(api.GET("/stock/purchases", { params: { query: { from, to } } })),
  });

export const purchaseQuery = (id: number) =>
  queryOptions({
    queryKey: [...stockKey, "purchase", id],
    queryFn: () =>
      call(api.GET("/stock/purchases/{id}", { params: { path: { id } } })),
  });

export function useAddIngredient() {
  return useMutation({
    mutationFn: (body: IngredientInput) =>
      call(api.POST("/ingredients", { body })),
    ...useRefresh(stockKey),
  });
}

export function useEditIngredient(id: number) {
  return useMutation({
    mutationFn: (body: IngredientEdit) =>
      call(api.PUT("/ingredients/{id}", { params: { path: { id } }, body })),
    ...useRefresh(stockKey),
  });
}

export function useSetIngredientActive(id: number) {
  return useMutation({
    mutationFn: (active: boolean) =>
      call(
        api.PUT("/ingredients/{id}/active", {
          params: { path: { id } },
          body: { active },
        }),
      ),
    ...useRefresh(stockKey),
  });
}

export function useAddBatch() {
  return useMutation({
    mutationFn: (body: BatchInput) => call(api.POST("/batches", { body })),
    ...useRefresh(stockKey),
  });
}

export function useEditBatch(id: number) {
  return useMutation({
    mutationFn: (body: BatchEdit) =>
      call(api.PUT("/batches/{id}", { params: { path: { id } }, body })),
    ...useRefresh(stockKey),
  });
}

export function useSetBatchActive(id: number) {
  return useMutation({
    mutationFn: (active: boolean) =>
      call(
        api.PUT("/batches/{id}/active", {
          params: { path: { id } },
          body: { active },
        }),
      ),
    ...useRefresh(stockKey),
  });
}

/** Every line becomes a purchase of its own. */
export function useAddPurchases() {
  return useMutation({
    mutationFn: (body: StockPurchaseInput) =>
      call(api.POST("/stock/purchases", { body })),
    ...useRefresh(stockKey),
  });
}

export function useCancelPurchase(id: number) {
  return useMutation({
    mutationFn: (body: StockPurchaseCancellation) =>
      call(
        api.PUT("/stock/purchases/{id}/cancellation", {
          params: { path: { id } },
          body,
        }),
      ),
    ...useRefresh(stockKey),
  });
}
