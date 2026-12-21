import {
  api,
  call,
  type MenuRow,
  type ProductEdit,
  type ProductInput,
} from "@cerita-kopi/api";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";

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

/** Says what the rows of a menu file would change, and saves nothing. */
export function usePreviewMenu() {
  return useMutation({
    mutationFn: (rows: MenuRow[]) =>
      call(api.POST("/menu/import", { body: { rows, dryRun: true } })),
  });
}

export function useImportMenu() {
  return useMutation({
    mutationFn: (rows: MenuRow[]) =>
      call(api.POST("/menu/import", { body: { rows } })),
    ...useRefresh(menuQuery.queryKey),
  });
}
