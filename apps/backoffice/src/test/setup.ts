import { vi } from "vitest";
import "./server.ts";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});
