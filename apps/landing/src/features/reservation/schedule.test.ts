import { describe, expect, test } from "vitest";
import {
  bookableDates,
  formatLongDate,
  formatMonths,
  openTimes,
} from "./schedule";

const times = ["10:00", "13:00", "16:00", "19:00"];
const wib = (dateTime: string) => Date.parse(`${dateTime}+07:00`);

describe("openTimes", () => {
  test("leaves out times that have passed today", () => {
    const now = wib("2026-12-13T12:30:00");
    expect(openTimes(times, "2026-12-13", now)).toEqual([
      "13:00",
      "16:00",
      "19:00",
    ]);
  });

  test("closes a time the moment it starts", () => {
    const now = wib("2026-12-13T13:00:00");
    expect(openTimes(times, "2026-12-13", now)).toEqual(["16:00", "19:00"]);
  });

  test("keeps every time on a later date", () => {
    const now = wib("2026-12-13T18:00:00");
    expect(openTimes(times, "2026-12-14", now)).toEqual(times);
  });
});

describe("bookableDates", () => {
  test("starts today while a time is still open", () => {
    const dates = bookableDates(times, 14, wib("2026-12-13T18:59:00"));
    expect(dates).toHaveLength(14);
    expect(dates[0]).toBe("2026-12-13");
    expect(dates[13]).toBe("2026-12-26");
  });

  test("starts tomorrow after the last time", () => {
    const dates = bookableDates(times, 14, wib("2026-12-13T19:00:00"));
    expect(dates[0]).toBe("2026-12-14");
  });

  test("uses the WIB date when UTC is still on the day before", () => {
    const dates = bookableDates(times, 14, Date.parse("2026-12-13T17:30:00Z"));
    expect(dates[0]).toBe("2026-12-14");
  });

  test("continues into the next year", () => {
    const dates = bookableDates(times, 14, wib("2026-12-25T09:00:00"));
    expect(dates[7]).toBe("2027-01-01");
  });
});

describe("formatting", () => {
  test("writes dates in Indonesian", () => {
    expect(formatLongDate("2026-12-19")).toBe("Sabtu, 19 Desember 2026");
  });

  test("names one month, or both when the dates span two", () => {
    expect(formatMonths("2026-12-13", "2026-12-26")).toBe("Desember 2026");
    expect(formatMonths("2026-12-25", "2027-01-07")).toMatch(
      /^Desember 2026\s–\sJanuari 2027$/,
    );
  });
});
