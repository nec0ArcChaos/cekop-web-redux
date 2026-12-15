import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { answer, resetServer } from "./server.ts";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});
Element.prototype.scrollIntoView = () => {};

// The same as for `expect.poll` in vite.config.ts.
configure({ asyncUtilTimeout: 5_000 });

beforeEach(() => {
  // The menu needs this on every page.
  const body = { waiting: 0, newest: 0, version: 0 };
  answer("GET /api/reservations/news", { body });
});

afterEach(async () => {
  cleanup();
  sessionStorage.clear();
  // Requests that the page was about to send would count for the next test.
  await new Promise((resolve) => setTimeout(resolve));
  resetServer();
});
