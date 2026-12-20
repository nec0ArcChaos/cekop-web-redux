import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { answer, resetServer } from "./server.ts";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});
Element.prototype.scrollIntoView = () => {};
vi.stubGlobal("matchMedia", () => ({ matches: true }));

// It has no windows on top of the page either.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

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
