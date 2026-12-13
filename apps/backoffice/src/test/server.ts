import { vi } from "vitest";

type Answer = { status?: number; body?: unknown };

const answers = new Map<string, Answer>();

// This file is loaded before the API client, which keeps a reference to fetch.
vi.stubGlobal("fetch", async (request: Request) => {
  const route = `${request.method} ${new URL(request.url).pathname}`;
  const answer = answers.get(route);
  if (!answer) throw new Error(`The test has no answer for ${route}`);
  const { status = 200, body } = answer;
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
  });
});

/** Sets what the server answers, for example to "GET /api/me". */
export function answer(route: string, response: Answer) {
  answers.set(route, response);
}

export function forgetAnswers() {
  answers.clear();
}
