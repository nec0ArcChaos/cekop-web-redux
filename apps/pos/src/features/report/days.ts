import { queryOptions } from "@tanstack/react-query";
import { withStorage } from "../storage/storage.ts";

/** The days with orders or cash counts, the latest first. */
export const daysQuery = queryOptions({
  queryKey: ["days"],
  queryFn: listDays,
});

function listDays() {
  return withStorage(async (storage) => {
    const days = new Set([
      ...(await storage.days("orders")),
      ...(await storage.days("counts")),
    ]);
    return [...days].sort().reverse();
  });
}
