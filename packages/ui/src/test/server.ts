import { vi } from "vitest";

type Answer = { status?: number; body?: unknown };

const answers = new Map<string, Answer>();
const requests = new Map<string, unknown[]>();

// This file is loaded before the API client, which keeps a reference to fetch.
vi.stubGlobal("fetch", async (request: Request) => {
  const { pathname, search } = new URL(request.url);
  const route = `${request.method} ${pathname}`;
  const answer = answers.get(route + search) ?? answers.get(route);

  const sent = await request.text();
  const earlier = requests.get(route) ?? [];
  requests.set(route, [...earlier, sent ? JSON.parse(sent) : undefined]);

  if (!answer) throw new Error(`The test has no answer for ${route}${search}`);
  const { status = 200, body } = answer;
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
  });
});

/**
 * Sets what the server answers, for example to "GET /api/me". With a query,
 * such as "?date=2026-12-19", it is only for that one.
 */
export function answer(route: string, response: Answer) {
  answers.set(route, response);
}

/** Sets what the server answers if it refuses a request. */
export function refuse(
  route: string,
  status: number,
  detail: string,
  fields?: { name: string; message: string }[],
) {
  answer(route, { status, body: { status, detail, fields } });
}

/** What the app sent last, or nothing if it did not use the route. */
export function sentTo(route: string): unknown {
  return requests.get(route)?.at(-1);
}

export function requestCount(route: string): number {
  return requests.get(route)?.length ?? 0;
}

export function resetServer() {
  answers.clear();
  requests.clear();
}
