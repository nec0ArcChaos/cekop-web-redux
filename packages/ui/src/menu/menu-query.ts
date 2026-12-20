import { api, call } from "@cerita-kopi/api";
import { queryOptions } from "@tanstack/react-query";

/**
 * All products by category, also the ones that are no longer sold. Asks again
 * every 30 seconds, because anyone can say that something is sold out.
 */
export const menuQuery = queryOptions({
  queryKey: ["menu"],
  queryFn: () => call(api.GET("/menu")),
  refetchInterval: 30_000,
});
