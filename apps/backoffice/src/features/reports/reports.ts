import { api, call } from "@cerita-kopi/api";
import { queryOptions } from "@tanstack/react-query";
import type { Span } from "./periods.ts";

/**
 * What was sold in a span of days. The key starts like the ones of the sales,
 * so saving or cancelling a day loads it again.
 */
export const reportQuery = ({ from, to }: Span) =>
  queryOptions({
    queryKey: ["sales", "report", from, to],
    queryFn: () =>
      call(api.GET("/sales/report", { params: { query: { from, to } } })),
    refetchInterval: 60_000,
  });
