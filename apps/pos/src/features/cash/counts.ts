import { queryOptions } from "@tanstack/react-query";
import type { Person } from "../payment/payment.ts";
import { inOneStep, withStorage } from "../storage/storage.ts";
import type { CashCount, CashKind } from "./cash.ts";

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
    (await storage.where("counts", "day", day)).sort(
      (a, b) => a.at.getTime() - b.at.getTime(),
    ),
  );

export const saveCount = (count: CashRecord) =>
  inOneStep((step) => step.add("counts", count));

export const toCashCount = ({ by, ...count }: CashRecord): CashCount => ({
  ...count,
  by: by.name,
});
