import { expect, test } from "vitest";
import { compareCash, type CashCount, type CashOrder } from "./cash.ts";

const at = (time: string) => new Date(`2026-12-20T${time}:00Z`);

const count = (
  kind: CashCount["kind"],
  amount: number,
  time: string,
): CashCount => ({
  id: time,
  kind,
  amount,
  note: "",
  by: "Sari",
  at: at(time),
});

const orders: CashOrder[] = [
  { total: 50_000, paidAt: at("10:00") },
  { total: 20_000, paidAt: at("11:00"), cancelledAt: at("11:05") },
];

test("knows what should be in the drawer", () => {
  expect(compareCash([], orders)).toMatchObject({
    sold: 50_000,
    expected: undefined,
    difference: undefined,
  });
  expect(
    compareCash([count("opening", 200_000, "09:00")], orders),
  ).toMatchObject({ expected: 250_000, difference: undefined });
});

test("compares it with the latest count of each kind", () => {
  const counts = [
    count("opening", 100_000, "09:00"),
    count("closing", 10_000, "15:00"),
    // Someone can correct the opening count at any time.
    count("opening", 200_000, "15:30"),
    count("closing", 245_000, "16:00"),
  ];
  expect(compareCash(counts, orders)).toMatchObject({
    sold: 50_000,
    soldLater: 0,
    expected: 250_000,
    difference: -5_000,
  });
});

test("leaves out what happened after the count", () => {
  const counts = [
    count("opening", 200_000, "09:00"),
    count("closing", 270_000, "11:02"),
  ];
  const later = { total: 30_000, paidAt: at("12:00") };
  // The order of 11.00 was cancelled at 11.05, so its money was still there.
  expect(compareCash(counts, [...orders, later])).toMatchObject({
    sold: 70_000,
    soldLater: 10_000,
    difference: 0,
  });
});
