import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { answer, resetServer } from "./server.ts";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});
Element.prototype.scrollIntoView = () => {};

beforeEach(() => {
  // The menu needs this on every page.
  const body = { waiting: 0, newest: 0, version: 0 };
  answer("GET /api/reservations/news", { body });
});

afterEach(() => {
  cleanup();
  resetServer();
});
