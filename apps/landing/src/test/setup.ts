import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// The same as for the tests in the back office.
configure({ asyncUtilTimeout: 5_000 });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
