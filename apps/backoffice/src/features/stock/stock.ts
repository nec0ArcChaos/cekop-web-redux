import {
  api,
  call,
  type BatchEdit,
  type BatchInput,
  type IngredientEdit,
  type IngredientInput,
} from "@cerita-kopi/api";
import { queryOptions, useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";

/**
 * The start of every key below. An ingredient says which batches use it, so
 * everything is loaded again after any change.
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
