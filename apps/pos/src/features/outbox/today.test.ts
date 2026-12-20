import { answer } from "@cerita-kopi/ui/test/server.ts";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { PaidOrder } from "../payment/payment.ts";
import { dayOf, nextOrder, todayQuery } from "./today.ts";

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-20T19:00+07:00"),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const waiting = (number: number, madeAt: string) =>
  ({ number, madeAt: new Date(madeAt) }) as PaidOrder;

const ask = (client = new QueryClient()) => client.fetchQuery(todayQuery);
const answerToday = (now: string, lastNumber: number) =>
  answer("GET /api/orders/today", {
    body: { now, day: dayOf(new Date(now)), lastNumber },
  });

test.each([
  ["2026-12-19T00:00+07:00", "2026-12-18"],
  ["2026-12-19T03:59+07:00", "2026-12-18"],
  ["2026-12-19T04:00+07:00", "2026-12-19"],
  ["2026-12-19T23:59+07:00", "2026-12-19"],
])("an order at %s counts for %s", (moment, day) => {
  expect(dayOf(new Date(moment))).toBe(day);
});

test("counts on from the last order that anyone knows", () => {
  const today = { day: "2026-12-20", lastNumber: 4, clockBehind: 0 };
  expect(nextOrder(undefined, []).number).toBe(1);
  expect(nextOrder(today, []).number).toBe(5);
  expect(
    nextOrder(today, [
      waiting(30, "2026-12-20T03:00+07:00"),
      waiting(6, "2026-12-20T12:00+07:00"),
      waiting(5, "2026-12-20T11:00+07:00"),
    ]).number,
  ).toBe(7);
  // It still is yesterday for the tablet.
  expect(nextOrder({ ...today, day: "2026-12-19" }, []).number).toBe(1);
});

test("does not count back while the server misses orders", async () => {
  const client = new QueryClient();
  client.setQueryData(todayQuery.queryKey, {
    day: "2026-12-20",
    lastNumber: 9,
    clockBehind: 0,
  });
  answerToday("2026-12-20T12:00:00Z", 6);
  expect(await ask(client)).toMatchObject({ lastNumber: 9 });
  answerToday("2026-12-21T12:00:00Z", 2);
  expect(await ask(client)).toMatchObject({ lastNumber: 2 });
});

test("uses the time of the server if the clock of the tablet is wrong", async () => {
  answerToday("2026-12-20T12:00:20Z", 0);
  expect((await ask()).clockBehind).toBe(0);

  // The tablet thinks that it is a day earlier.
  answerToday("2026-12-21T12:00:00Z", 3);
  const { madeAt, number } = nextOrder(await ask(), []);
  expect(madeAt).toEqual(new Date("2026-12-21T12:00:00Z"));
  expect(number).toBe(4);
});
