import { expect, test } from "vitest";
import { keyNextTo, periodOf, spansOf } from "./periods.ts";
import { ticksFor } from "../../lib/ticks.ts";

/** A Monday evening in the café. */
const today = "2026-12-14";

test("shows the days of a month", () => {
  const november = periodOf("hari", "2026-11", today);
  expect([november.first, november.last, november.title]).toEqual([
    "2026-11-01",
    "2026-11-30",
    "November 2026",
  ]);
  expect(november.buckets).toHaveLength(30);
  const labels = november.buckets.map(({ label }) => label).filter(Boolean);
  expect(labels).toEqual(["1", "8", "15", "22", "29"]);
  expect(november.buckets[0].name).toBe("Min, 1 Nov");
});

test("shows twelve weeks that start on Monday", () => {
  const weeks = periodOf("minggu", "2026-11-19", today);
  expect(weeks.key).toBe("2026-11-16");
  expect([weeks.first, weeks.last]).toEqual(["2026-08-31", "2026-11-22"]);
  expect(weeks.buckets).toHaveLength(12);
  expect(weeks.buckets.at(-1)).toMatchObject({
    first: "2026-11-16",
    last: "2026-11-22",
    name: "16–22 November 2026",
    label: "16 Nov",
  });
});

test("shows the months of a year", () => {
  const year = periodOf("bulan", "2025", today);
  expect(year.buckets.map(({ label }) => label)).toEqual(
    "Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des".split(" "),
  );
  expect(year.buckets[1]).toMatchObject({
    first: "2025-02-01",
    last: "2025-02-28",
    name: "Februari 2025",
  });
});

test("shows now instead of a period that has not begun or is no period", () => {
  for (const key of ["2027-01", "2026-13", "besok", ""]) {
    expect(periodOf("hari", key, today).key).toBe("2026-12");
  }
  expect(periodOf("minggu", "2026-12-25", today).key).toBe("2026-12-14");
  expect(periodOf("bulan", "2027", today).key).toBe("2026");
  expect(periodOf("bulan", "26", today).key).toBe("2026");
});

test("goes back as far as wanted, but not into the future", () => {
  const now = periodOf("minggu", "", today);
  expect(keyNextTo(now, -1, today)).toBe("2026-09-21");
  expect(keyNextTo(now, 1, today)).toBeUndefined();
  const before = periodOf("hari", "2026-11", today);
  expect(keyNextTo(before, 1, today)).toBe("2026-12");
});

test("compares what has passed with as many days of the period before", () => {
  const spans = (grouping: "hari" | "minggu" | "bulan", key: string) =>
    spansOf(periodOf(grouping, key, today), today);
  expect(spans("hari", "2026-12")).toEqual({
    current: { from: "2026-12-01", to: "2026-12-14" },
    previous: { from: "2026-11-01", to: "2026-11-14" },
  });
  // A month of 31 days is compared with the whole month before it.
  expect(spans("hari", "2026-10").previous).toEqual({
    from: "2026-09-01",
    to: "2026-09-30",
  });
  expect(spans("minggu", "").previous).toEqual({
    from: "2026-07-06",
    to: "2026-09-21",
  });
  expect(spans("bulan", "2026").previous).toEqual({
    from: "2025-01-01",
    to: "2025-12-14",
  });
});

test("has round numbers along the side of the graph", () => {
  expect(ticksFor(0)).toEqual([0]);
  expect(ticksFor(7)).toEqual([0, 2, 4, 6, 8]);
  expect(ticksFor(1_850_000)).toEqual([
    0, 500_000, 1_000_000, 1_500_000, 2_000_000,
  ]);
  expect(ticksFor(2_000_000)).toEqual([
    0, 500_000, 1_000_000, 1_500_000, 2_000_000,
  ]);
});

test("goes below 0 for amounts below it", () => {
  expect(ticksFor(0, -7)).toEqual([-8, -6, -4, -2, 0]);
  expect(ticksFor(300_000, -150_000)).toEqual([-200_000, 0, 200_000, 400_000]);
});
