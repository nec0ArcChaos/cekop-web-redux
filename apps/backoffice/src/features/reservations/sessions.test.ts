import type { ReservationDay } from "@cerita-kopi/api";
import { expect, test } from "vitest";
import {
  firstFreeSession,
  formatSession,
  readSession,
  sessionValue,
} from "./sessions.ts";

function weekend(date: string, ...taken: string[]): ReservationDay {
  const sessions = [
    { time: "19:00", end: "22:00", taken: taken.includes("19:00") },
    { time: "23:00", end: "02:00", taken: taken.includes("23:00") },
  ];
  return { date, sessions, taken: taken.length, closed: false, reason: "" };
}

const days: ReservationDay[] = [
  weekend("2026-12-18"),
  weekend("2026-12-19", "19:00"),
  { ...weekend("2026-12-25"), closed: true },
  weekend("2026-12-26"),
];

const at = (moment: string) => Date.parse(`${moment}:00+07:00`);

test("suggests the session that a request would get", () => {
  const fridayEvening = at("2026-12-18T18:30");
  expect(firstFreeSession(days, 24, fridayEvening)).toBe("2026-12-19 23:00");
  expect(firstFreeSession(days, 0, fridayEvening)).toBe("2026-12-18 19:00");
  // On Christmas the café is closed.
  expect(firstFreeSession(days, 24, at("2026-12-19T19:00"))).toBe(
    "2026-12-26 19:00",
  );
  expect(firstFreeSession(days, 24, at("2026-12-26T00:00"))).toBeUndefined();
});

test("writes sessions the way people read them", () => {
  expect(formatSession("19:00", "22:00")).toBe("19.00–22.00");
  expect(formatSession("23:00", "02:00")).toBe("23.00–02.00");
});

test("keeps the date and the time in one field", () => {
  expect(readSession(sessionValue("2026-12-19", "23:00"))).toEqual({
    date: "2026-12-19",
    time: "23:00",
  });
  expect(readSession("")).toEqual({ date: "", time: "" });
});
