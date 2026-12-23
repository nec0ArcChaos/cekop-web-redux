import { api, call } from "@cerita-kopi/api";
import { queryOptions } from "@tanstack/react-query";

/** What was earned, spent and left over, per day or per month. */
export const financeQuery = (from: string, to: string, step: "day" | "month") =>
  queryOptions({
    queryKey: ["finance", from, to, step],
    queryFn: () =>
      call(api.GET("/finance", { params: { query: { from, to, step } } })),
  });
