import type { CashCount, CashKind } from "@cerita-kopi/ui/cash.ts";
import { queryOptions } from "@tanstack/react-query";
import type { Person } from "../payment/payment.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";

/** A count of the money in the drawer. */
export type CashRecord = {
  id: string;
  /** The day it is for, see lib/day.ts. */
  day: string;
  kind: CashKind;
  amount: number;
  note: string;
  by: Person;
  at: Date;
};

/** The counts of a day, the oldest first. */
export const countsQuery = (day: string) =>
  queryOptions({
    queryKey: ["cash-counts", day],
    queryFn: () => listCounts(day),
  });

const listCounts = (day: string) =>
  withStorage(async (storage) =>
    (await storage.getAllFromIndex("counts", "day", day)).sort(
      (a, b) => a.at.getTime() - b.at.getTime(),
    ),
  );

export const saveCount = (count: CashRecord) =>
  withStorage((storage) =>
    inOneStep(storage, ["counts"], (step) =>
      step.objectStore("counts").add(count),
    ),
  );

export const toCashCount = ({ by, ...count }: CashRecord): CashCount => ({
  ...count,
  by: by.name,
});
