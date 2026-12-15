import { afterEach, expect, test, vi } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  formatLongDate,
  formatMoment,
  formatMonths,
  formatPeriod,
  formatShortDate,
  isDate,
  lastDayOf,
  nameOfDate,
  today,
} from "./dates.ts";

afterEach(() => {
  vi.useRealTimers();
});

test("uses the date in the café when it is still yesterday in UTC", () => {
  vi.useFakeTimers({ now: new Date("2026-12-18T16:59:59Z") });
  expect(today()).toBe("2026-12-18");
  vi.setSystemTime(new Date("2026-12-18T17:00:00Z"));
  expect(today()).toBe("2026-12-19");
});

test("counts days across months and years", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  expect(daysBetween("2026-12-19", "2027-01-01")).toBe(13);
  expect(daysBetween("2026-12-19", "2026-12-18")).toBe(-1);
});

test("counts months, however long they are", () => {
  expect(addMonths("2026-12", 1)).toBe("2027-01");
  expect(addMonths("2027-01", -2)).toBe("2026-11");
  expect(lastDayOf("2027-02")).toBe("2027-02-28");
  expect(lastDayOf("2028-02")).toBe("2028-02-29");
  expect(lastDayOf("2026-12")).toBe("2026-12-31");
});

test("only accepts dates that exist", () => {
  expect(isDate("2026-12-19")).toBe(true);
  for (const wrong of ["2026-02-30", "2026-13-01", "19-12-2026", "besok", ""]) {
    expect(isDate(wrong), wrong).toBe(false);
  }
});

test("has a name for today and yesterday", () => {
  expect(nameOfDate("2027-01-01", "2027-01-01")).toBe("Hari ini");
  expect(nameOfDate("2026-12-31", "2027-01-01")).toBe("Kemarin");
  expect(nameOfDate("2026-12-30", "2027-01-01")).toBeUndefined();
  expect(nameOfDate("2027-01-02", "2027-01-01")).toBeUndefined();
});

test("writes a moment as the clock in the café shows it", () => {
  expect(formatMoment("2026-12-18T16:59:59.999Z")).toBe("18 Des jam 23:59");
  expect(formatMoment("2026-12-18T17:00:00Z")).toBe("19 Des jam 00:00");
  expect(formatMoment("2026-12-19T01:05:00.123456+07:00")).toBe(
    "19 Des jam 01:05",
  );
});

test("writes dates in Indonesian", () => {
  expect(formatLongDate("2026-12-19")).toBe("Sabtu, 19 Desember 2026");
  expect(formatLongDate("2027-01-01")).toBe("Jumat, 1 Januari 2027");
  expect(formatShortDate("2026-12-19")).toBe("Sab, 19 Des");
  expect(formatPeriod("2027-03-20", "2027-03-28")).toBe("20–28 Maret 2027");
  expect(formatPeriod("2026-12-25", "2026-12-25")).toBe(
    "Jumat, 25 Desember 2026",
  );
  expect(formatMonths("2026-12-13", "2026-12-26")).toBe("Desember 2026");
  expect(formatMonths("2026-12-19", "2027-01-01")).toMatch(
    /^Desember 2026\s–\sJanuari 2027$/,
  );
});
