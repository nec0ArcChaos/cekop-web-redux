import { describe, expect, test, vi } from "vitest";
import {
  loadAvailability,
  sendReservation,
  type Availability,
} from "./gateway";
import type { Reservation } from "./types";

const gateway = "https://gateway.test";

const availability: Availability = {
  open: true,
  weekdays: [5, 6],
  times: ["19:00", "23:00"],
  hours: 3,
  replyTime: "Kami balas di jam buka.",
};

const reservation: Reservation = {
  name: "Rina",
  whatsapp: "0812-3456-7890",
  address: "Jl. Kenanga 5, Bandung",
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

const load = () => loadAvailability(gateway, new AbortController().signal);

describe("loadAvailability", () => {
  test("asks the gateway without cookies or a cached copy", async () => {
    const fetch = answer(200, availability);
    expect(await load()).toEqual(availability);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://gateway.test/reservations/availability");
    expect(init).toMatchObject({ credentials: "omit", cache: "no-store" });
  });

  test("a schedule that is full is still a schedule", async () => {
    answer(200, { ...availability, open: false });
    expect((await load()).open).toBe(false);
  });

  test.each([
    ["no days", { ...availability, weekdays: [] }],
    ["a day after Saturday", { ...availability, weekdays: [5, 7] }],
    ["no times", { ...availability, times: [] }],
    ["a time that is no time", { ...availability, times: ["7 malam"] }],
    ["sessions without a length", { ...availability, hours: 0 }],
    ["no word on whether it is full", { ...availability, open: undefined }],
    ["a page instead", "<html>Bad gateway</html>"],
  ])("an answer with %s cannot be used", async (_, body) => {
    answer(200, body);
    await expect(load()).rejects.toThrow();
  });

  test("an error cannot be used", async () => {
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
      name: "Rina",
      whatsapp: "0812-3456-7890",
      address: "Jl. Kenanga 5, Bandung",
      story: "Lagi capek kuliah.",
    });
  });

  test("sends nothing else, which the gateway would refuse", async () => {
    const fetch = answer(201);
    const more = { ...reservation, date: "2026-12-25" };
    await sendReservation(gateway, more);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).not.toHaveProperty(
      "date",
    );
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
