import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { resetServer } from "./server.ts";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});

afterEach(() => {
  cleanup();
  resetServer();
});
