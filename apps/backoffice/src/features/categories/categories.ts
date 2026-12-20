import { api, call, type CategoryInput } from "@cerita-kopi/api";
import { useMutation } from "@tanstack/react-query";
import { useRefresh } from "@cerita-kopi/ui/use-refresh.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";

export function useAddCategory() {
  return useMutation({
    mutationFn: (body: CategoryInput) =>
      call(api.POST("/categories", { body })),
    ...useRefresh(menuQuery.queryKey),
  });
}

export function useEditCategory(id: number) {
  return useMutation({
    mutationFn: (body: CategoryInput) =>
      call(api.PUT("/categories/{id}", { params: { path: { id } }, body })),
    ...useRefresh(menuQuery.queryKey),
  });
}

/** Leaves the menu as it was, because the category's page still needs it then. */
export function useDeleteCategory(id: number) {
  const { onError } = useRefresh(menuQuery.queryKey);
  return useMutation({
    mutationFn: () =>
      call(api.DELETE("/categories/{id}", { params: { path: { id } } })),
    onError,
  });
}
