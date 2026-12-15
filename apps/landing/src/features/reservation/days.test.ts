import { expect, test } from "vitest";
import { daysOfCalendar, daysOfSchedule } from "./days";
import type { Calendar } from "./gateway";

const times = ["10:00", "13:00", "16:00", "19:00"];
const wib = (dateTime: string) => Date.parse(`${dateTime}+07:00`);

const calendar: Calendar = {
  days: [
    { date: "2026-12-18", status: "open", times: ["13:00", "16:00", "19:00"] },
    { date: "2026-12-19", status: "full", times: [] },
    { date: "2026-12-20", status: "closed", times: [] },
    { date: "2026-12-21", status: "open", times },
  ],
  times,
  places: 5,
  delivery: false,
  replyTime: "Kami balas di jam buka.",
};

test("keeps the days as the gateway sent them", () => {
  expect(daysOfCalendar(calendar, wib("2026-12-18T12:00"))).toEqual([
    { date: "2026-12-18", status: "open", times: ["13:00", "16:00", "19:00"] },
    { date: "2026-12-19", status: "full", times: [] },
    { date: "2026-12-20", status: "closed", times: [] },
    { date: "2026-12-21", status: "open", times },
  ]);
});

test("leaves out the times that started after the gateway answered", () => {
  const days = daysOfCalendar(calendar, wib("2026-12-18T16:00"));
  expect(days[0]).toEqual({
    date: "2026-12-18",
    status: "open",
    times: ["19:00"],
  });
});

test("a day is over once its last time has started", () => {
  const days = daysOfCalendar(calendar, wib("2026-12-18T19:00"));
  expect(days[0]).toEqual({ date: "2026-12-18", status: "over", times: [] });
  expect(days[3].status).toBe("open");
});

test("without the gateway, every day is open", () => {
  const days = daysOfSchedule(times, 3, wib("2026-12-18T12:00"));
  expect(days).toEqual([
    { date: "2026-12-18", status: "open", times: ["13:00", "16:00", "19:00"] },
    { date: "2026-12-19", status: "open", times },
    { date: "2026-12-20", status: "open", times },
  ]);
});
