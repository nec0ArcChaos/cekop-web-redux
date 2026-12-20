import { api } from "@cerita-kopi/api";
import { expect, test, vi } from "vitest";
import { answer } from "@cerita-kopi/ui/test/server.ts";
import { markUnattendedRequests } from "./unattended.ts";

test("tells the server when nobody has touched the page for a while", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  answer("GET /api/me", { body: {} });
  markUnattendedRequests();

  let marked: boolean | undefined;
  api.use({
    onRequest({ request }) {
      marked = request.headers.has("Unattended");
    },
  });
  await api.GET("/me");
  expect(marked).toBe(false);

  vi.setSystemTime(Date.now() + 61_000);
  await api.GET("/me");
  expect(marked).toBe(true);

  window.dispatchEvent(new KeyboardEvent("keydown"));
  await api.GET("/me");
  expect(marked).toBe(false);
  vi.useRealTimers();
});
