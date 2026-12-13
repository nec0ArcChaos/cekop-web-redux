import { vi } from "vitest";

type Answer = { status?: number; body?: unknown };

const answers = new Map<string, Answer>();
const requests = new Map<string, unknown>();

// This file is loaded before the API client, which keeps a reference to fetch.
vi.stubGlobal("fetch", async (request: Request) => {
  const route = `${request.method} ${new URL(request.url).pathname}`;
  const answer = answers.get(route);
  if (!answer) throw new Error(`The test has no answer for ${route}`);

  const sent = await request.text();
  requests.set(route, sent ? JSON.parse(sent) : undefined);
  const { status = 200, body } = answer;
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
  });
});

/** Sets what the server answers, for example to "GET /api/me". */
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
  return requests.get(route);
}

export function resetServer() {
  answers.clear();
  requests.clear();
}
