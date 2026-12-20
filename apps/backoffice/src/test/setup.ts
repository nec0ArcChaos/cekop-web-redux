import "@cerita-kopi/ui/test/dialog.ts";

import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { answer, resetServer } from "@cerita-kopi/ui/test/server.ts";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});
Element.prototype.scrollIntoView = () => {};
vi.stubGlobal("matchMedia", () => ({ matches: true }));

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
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  // Requests that the page was about to send would count for the next test.
  await new Promise((resolve) => setTimeout(resolve));
  resetServer();
});
