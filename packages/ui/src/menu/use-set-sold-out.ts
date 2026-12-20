import { api, call } from "@cerita-kopi/api";
import { useMutation } from "@tanstack/react-query";
import { useRefresh } from "../use-refresh.ts";
import { menuQuery } from "./menu-query.ts";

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
