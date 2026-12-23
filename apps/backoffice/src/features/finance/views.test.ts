import { expect, test } from "vitest";
import { pageOf, shownOf } from "./views.ts";

const today = "2026-12-14";

test("shows this month without a choice", () => {
  const shown = shownOf("bulan", "", today);
  expect(shown).toMatchObject({
    key: "2026-12",
    title: "Desember 2026",
    from: "2026-12-01",
    to: "2026-12-14",
    step: "day",
    previous: "2026-11",
    next: undefined,
  });
  expect(shown.slots).toHaveLength(31);
  expect(shown.slots.map(({ label }) => label).filter(Boolean)).toEqual([
    "1",
    "8",
    "15",
    "22",
    "29",
  ]);
});

test("shows a whole month that is over", () => {
  expect(shownOf("bulan", "2026-02", today)).toMatchObject({
    from: "2026-02-01",
    to: "2026-02-28",
    next: "2026-03",
  });
});

test("shows a year by month, until today", () => {
  const shown = shownOf("tahun", "2026", today);
  expect(shown).toMatchObject({
    from: "2026-01-01",
    to: "2026-12-14",
    step: "month",
    previous: "2025",
    next: undefined,
  });
  expect(shown.slots[11]).toEqual({
    first: "2026-12-01",
    label: "Des",
    minor: true,
    name: "Desember 2026",
  });
  expect(shownOf("tahun", "2025", today)).toMatchObject({
    to: "2025-12-31",
    next: "2026",
  });
});

test("shows one day, never one that is still to come", () => {
  expect(shownOf("hari", "2026-12-01", today)).toMatchObject({
    title: "Selasa, 1 Desember 2026",
    from: "2026-12-01",
    to: "2026-12-01",
    previous: "2026-11-30",
    next: "2026-12-02",
    slots: [],
  });
  expect(shownOf("hari", "2026-12-20", today).key).toBe(today);
  expect(shownOf("bulan", "2027-01", today).key).toBe("2026-12");
  expect(shownOf("tahun", "abcd", today).key).toBe("2026");
});

test("has an address for each view", () => {
  expect(pageOf("tahun", "2025")).toBe("/keuangan?lihat=tahun&periode=2025");
  expect(pageOf("hari")).toBe("/keuangan?lihat=hari");
});
