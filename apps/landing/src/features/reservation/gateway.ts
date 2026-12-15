import type { Reservation } from "./types";

// The server's gateway, see server/internal/reservations/website.go. The types
// follow what it answers.

export type CalendarDay = {
  /** WIB date, for example "2026-12-19". */
  date: string;
  status: "open" | "full" | "closed";
  /** The times that can still be chosen. Empty unless the day is open. */
  times: string[];
};

export type Calendar = {
  days: CalendarDay[];
  /** The times of a day. */
  times: string[];
  /** How many reservations a day can have. */
  places: number;
  /** Whether customers can ask for a delivery. */
  delivery: boolean;
  /** When the café answers, to show after a request is sent. */
  replyTime: string;
};

export type SendResult =
  | { status: "sent" }
  /** Something in the form needs another look. */
  | { status: "invalid"; detail: string; fields: Record<string, string> }
  /** The visitor has sent too many requests for now. */
  | { status: "busy"; detail: string }
  /** No answer, or one that the website cannot use. */
  | { status: "unreachable" };

const readTimeout = 8_000;
// Longer, because a request that takes long may still arrive.
const sendTimeout = 20_000;

type Answer = { status: number; body: unknown };

async function ask(
  url: string,
  init: RequestInit,
  timeout: number,
  signal?: AbortSignal,
): Promise<Answer> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, timeout);
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    });
    return { status: response.status, body: parse(await response.text()) };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const at = (gateway: string, path: string) =>
  gateway.replace(/\/+$/, "") + path;

/** Throws if the gateway does not answer with a calendar. */
export async function loadCalendar(
  gateway: string,
  signal: AbortSignal,
): Promise<Calendar> {
  const answer = await ask(
    at(gateway, "/reservations/calendar"),
    {},
    readTimeout,
    signal,
  );
  if (answer.status !== 200 || !isCalendar(answer.body)) {
    throw new Error(
      `The gateway answered ${answer.status} without a calendar.`,
    );
  }
  return answer.body;
}

export async function sendReservation(
  gateway: string,
  reservation: Reservation,
): Promise<SendResult> {
  const { date, time, name, whatsapp, story, delivery, address } = reservation;
  const request = {
    date,
    time,
    name,
    whatsapp,
    story,
    ...(delivery ? { delivery, address } : {}),
  };

  let answer: Answer;
  try {
    answer = await ask(
      at(gateway, "/reservations"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      },
      sendTimeout,
    );
  } catch {
    return { status: "unreachable" };
  }

  const problem = problemOf(answer.body);
  if (answer.status === 201) return { status: "sent" };
  if (answer.status === 422 && problem)
    return { status: "invalid", ...problem };
  if (answer.status === 429 && problem) {
    return { status: "busy", detail: problem.detail };
  }
  return { status: "unreachable" };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isTimes = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every((time) => typeof time === "string" && /^\d\d:\d\d$/.test(time));

const isDay = (value: unknown): value is CalendarDay =>
  isRecord(value) &&
  typeof value.date === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(value.date) &&
  ["open", "full", "closed"].includes(value.status as string) &&
  isTimes(value.times);

// The form treats a calendar that it cannot show like no answer at all, so
// that the visitor can still use WhatsApp.
function isCalendar(value: unknown): value is Calendar {
  return (
    isRecord(value) &&
    Array.isArray(value.days) &&
    value.days.length > 0 &&
    value.days.every(isDay) &&
    isTimes(value.times) &&
    typeof value.places === "number" &&
    typeof value.delivery === "boolean" &&
    typeof value.replyTime === "string"
  );
}

/** The server's explanation, see server/internal/platform/apierror. */
function problemOf(body: unknown) {
  if (!isRecord(body) || typeof body.detail !== "string") return null;
  const fields: Record<string, string> = {};
  for (const field of Array.isArray(body.fields) ? body.fields : []) {
    if (isRecord(field) && typeof field.name === "string") {
      fields[field.name] ??= String(field.message);
    }
  }
  return { detail: body.detail, fields };
}
