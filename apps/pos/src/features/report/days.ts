import { queryOptions } from "@tanstack/react-query";
import { withStorage } from "../storage/storage.ts";

/** The days with orders or cash counts, the latest first. */
export const daysQuery = queryOptions({
  queryKey: ["days"],
  queryFn: listDays,
});

function listDays() {
  return withStorage(async (storage) => {
    const days = new Set<string>();
    for (const name of ["orders", "counts"] as const) {
      const index = storage.transaction(name).store.index("day");
      let cursor = await index.openKeyCursor(null, "nextunique");
      while (cursor) {
        days.add(cursor.key);
        cursor = await cursor.continue();
      }
    }
    return [...days].sort().reverse();
  });
}
