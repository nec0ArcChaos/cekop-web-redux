import { api, ApiError, call } from "@cerita-kopi/api";
import { queryOptions } from "@tanstack/react-query";
import type { PastOrder } from "../payment/payment.ts";

const SECOND = 1_000;
const HOUR = 3_600 * SECOND;

/** What the POS needs to give an order a number and a time by itself. */
export type Today = {
  /** The date that orders count for now. */
  day: string;
  lastNumber: number;
  /** How far the clock of this device is behind, in milliseconds. */
  clockBehind: number;
};

export const todayQuery = queryOptions({
  queryKey: ["orders", "today"],
  queryFn: async ({ client, queryKey }): Promise<Today> => {
    const asked = Date.now();
    const { now, day, lastNumber } = await call(api.GET("/orders/today"));
    // The app can be asleep before it gets to read the answer.
    if (Date.now() - asked > 10 * SECOND) throw new ApiError(0);

    const behind = new Date(now).getTime() - Date.now();
    const known = client.getQueryData<Today>(queryKey);
    return {
      day,
      // The server may not have the latest orders of this device yet.
      lastNumber: Math.max(lastNumber, numberOn(day, known)),
      // Less than a minute can also be a slow connection.
      clockBehind: Math.abs(behind) > 60 * SECOND ? behind : 0,
    };
  },
  refetchInterval: 30 * SECOND,
});

/** What time it is, also if the clock of this device is wrong. */
export const timeNow = (today: Today | undefined) =>
  new Date(Date.now() + (today?.clockBehind ?? 0));

/** The next order, with the latest that this device knows. */
export function nextOrder(today: Today | undefined, waiting: PastOrder[]) {
  const madeAt = timeNow(today);
  const day = dayOf(madeAt);
  const number =
    1 +
    Math.max(
      numberOn(day, today),
      ...waiting
        .filter((order) => dayOf(order.madeAt) === day)
        .map((order) => order.number),
    );
  return {
    madeAt,
    number,
    today: {
      day,
      lastNumber: number,
      clockBehind: today?.clockBehind ?? 0,
    },
  };
}

const numberOn = (day: string, today: Today | undefined) =>
  today?.day === day ? today.lastNumber : 0;

const dates = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" });

/**
 * The date that an order counts for. A new day starts at 04.00, the same as on
 * the server, see orders/orders.go.
 */
export const dayOf = (moment: Date) =>
  dates.format(moment.getTime() - 4 * HOUR);
