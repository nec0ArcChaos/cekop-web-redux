import { describe, expect, test, vi } from "vitest";
import { loadCalendar, sendReservation, type Calendar } from "./gateway";
import type { Reservation } from "./types";

const gateway = "https://gateway.test";

const calendar: Calendar = {
  days: [{ date: "2026-12-18", status: "open", times: ["13:00"] }],
  times: ["13:00"],
  places: 5,
  delivery: true,
  replyTime: "Kami balas di jam buka.",
};

const reservation: Reservation = {
  date: "2026-12-18",
  time: "13:00",
  name: "Rina",
  whatsapp: "0812-3456-7890",
  delivery: false,
  address: "",
  story: "Lagi capek kuliah.",
};

/** Makes the gateway answer every request this way, and returns what it got. */
function answer(status: number, body?: unknown) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return new Response(body === undefined ? null : text, { status });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const problem = (status: number, detail: string, fields?: object[]) => ({
  status,
  detail,
  fields,
});

function neverAnswer() {
  vi.stubGlobal(
    "fetch",
    (_url: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new DOMException("The gateway took too long.", "AbortError")),
        );
      }),
  );
}

const load = () => loadCalendar(gateway, new AbortController().signal);

describe("loadCalendar", () => {
  test("asks the gateway without cookies or a cached copy", async () => {
    const fetch = answer(200, calendar);
    expect(await load()).toEqual(calendar);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://gateway.test/reservations/calendar");
    expect(init).toMatchObject({ credentials: "omit", cache: "no-store" });
  });

  test.each([
    ["no days", { ...calendar, days: [] }],
    ["a day without a date", { ...calendar, days: [{ status: "open" }] }],
    [
      "another kind of day",
      { ...calendar, days: [{ ...calendar.days[0], status: "busy" }] },
    ],
    ["no times", { ...calendar, times: undefined }],
    ["a page instead", "<html>Bad gateway</html>"],
  ])("a calendar with %s is no calendar", async (_, body) => {
    answer(200, body);
    await expect(load()).rejects.toThrow();
  });

  test("an error is no calendar", async () => {
    answer(500, problem(500, "Ada gangguan di server."));
    await expect(load()).rejects.toThrow();
  });

  test("stops waiting after 8 seconds", async () => {
    vi.useFakeTimers();
    neverAnswer();
    const loading = expect(load()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(8_000);
    await loading;
  });
});

describe("sendReservation", () => {
  test("sends what the gateway needs", async () => {
    const fetch = answer(201);
    expect(await sendReservation(`${gateway}/`, reservation)).toEqual({
      status: "sent",
    });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://gateway.test/reservations");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      date: "2026-12-18",
      time: "13:00",
      name: "Rina",
      whatsapp: "0812-3456-7890",
      story: "Lagi capek kuliah.",
    });
  });

  test("says where a delivery goes", async () => {
    const fetch = answer(201);
    const delivery = { ...reservation, delivery: true, address: "Jl. Mawar 3" };
    await sendReservation(gateway, delivery);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      delivery: true,
      address: "Jl. Mawar 3",
    });
  });

  test("passes on what the server points out", async () => {
    const message = "Cek lagi nomornya, misalnya 0812-3456-7890.";
    answer(422, problem(422, message, [{ name: "whatsapp", message }]));
    expect(await sendReservation(gateway, reservation)).toEqual({
      status: "invalid",
      detail: message,
      fields: { whatsapp: message },
    });
  });

  test("passes on that the visitor has to wait", async () => {
    const detail = "Kamu sudah beberapa kali mengirim.";
    answer(429, problem(429, detail));
    expect(await sendReservation(gateway, reservation)).toEqual({
      status: "busy",
      detail,
    });
  });

  test.each([
    ["the server fails", 500, problem(500, "Ada gangguan di server.")],
    [
      "the website is not allowed",
      403,
      problem(403, "Website ini tidak bisa."),
    ],
    ["something else answers", 200, "<html>Hello</html>"],
    ["a mistake comes without an explanation", 422, "<html>Error</html>"],
  ])("cannot use it when %s", async (_, status, body) => {
    answer(status, body);
    expect(await sendReservation(gateway, reservation)).toEqual({
      status: "unreachable",
    });
  });

  test("cannot use it without a connection", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await sendReservation(gateway, reservation)).toEqual({
      status: "unreachable",
    });
  });

  test("stops waiting after 20 seconds", async () => {
    vi.useFakeTimers();
    neverAnswer();
    const sending = sendReservation(gateway, reservation);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await sending).toEqual({ status: "unreachable" });
  });
});
