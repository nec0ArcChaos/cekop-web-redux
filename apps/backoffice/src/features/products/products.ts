import {
  api,
  call,
  type ProductEdit,
  type ProductInput,
} from "@cerita-kopi/api";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { useMutation } from "@tanstack/react-query";
import { useRefresh } from "../../lib/use-refresh.ts";

export function useAddProduct() {
  return useMutation({
    mutationFn: (body: ProductInput) => call(api.POST("/products", { body })),
    ...useRefresh(menuQuery.queryKey),
  });
}

export function useEditProduct(id: number) {
  return useMutation({
    mutationFn: (body: ProductEdit) =>
      call(api.PUT("/products/{id}", { params: { path: { id } }, body })),
    ...useRefresh(menuQuery.queryKey),
  });
}

export function useSetProductActive(id: number) {
  return useMutation({
    mutationFn: (active: boolean) =>
      call(
        api.PUT("/products/{id}/active", {
          params: { path: { id } },
          body: { active },
        }),
      ),
    ...useRefresh(menuQuery.queryKey),
  });
}

export function useSetSoldOut(variantId: number) {
  return useMutation({
    mutationFn: (soldOut: boolean) =>
      call(
        api.PUT("/variants/{id}/sold-out", {
          params: { path: { id: variantId } },
          body: { soldOut },
        }),
      ),
    ...useRefresh(menuQuery.queryKey),
  });
}
