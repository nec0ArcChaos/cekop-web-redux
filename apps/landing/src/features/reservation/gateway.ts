import type { Schedule } from "./schedule";
import type { Reservation } from "./types";

// The server's gateway, see server/internal/reservations/website.go. The types
// follow what it answers.

export type Availability = Schedule & {
  /** Whether a request can still get a session. */
  open: boolean;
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

/** Throws if the gateway does not answer with what the form needs. */
export async function loadAvailability(
  gateway: string,
  signal: AbortSignal,
): Promise<Availability> {
  const answer = await ask(
    at(gateway, "/reservations/availability"),
    {},
    readTimeout,
    signal,
  );
  if (answer.status !== 200 || !isAvailability(answer.body)) {
    throw new Error(
      `The gateway answered ${answer.status} without the sessions.`,
    );
  }
  return answer.body;
}

export async function sendReservation(
  gateway: string,
  reservation: Reservation,
): Promise<SendResult> {
  // Only these, because the gateway refuses anything else.
  const { name, whatsapp, address, story } = reservation;
  const request = { name, whatsapp, address, story };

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

const isWhole = (value: unknown, min: number, max: number) =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max;

const isListOf = (value: unknown, isItem: (item: unknown) => boolean) =>
  Array.isArray(value) && value.length > 0 && value.every(isItem);

const isTime = (value: unknown) =>
  typeof value === "string" && /^\d\d:\d\d$/.test(value);

// The form treats an answer that it cannot show like no answer at all, so that
// the visitor can still use WhatsApp.
function isAvailability(value: unknown): value is Availability {
  return (
    isRecord(value) &&
    typeof value.open === "boolean" &&
    isListOf(value.weekdays, (day) => isWhole(day, 0, 6)) &&
    isListOf(value.times, isTime) &&
    isWhole(value.hours, 1, 23) &&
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
