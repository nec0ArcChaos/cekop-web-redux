import "@cerita-kopi/ui/test/dialog.ts";
import "fake-indexeddb/auto";

import { resetServer } from "@cerita-kopi/ui/test/server.ts";
import { cleanup } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, vi } from "vitest";

// jsdom has no layout, so it cannot scroll.
vi.stubGlobal("scrollTo", () => {});
Element.prototype.scrollIntoView = () => {};

afterEach(() => {
  cleanup();
  localStorage.clear();
  indexedDB = new IDBFactory();
  delete document.documentElement.dataset.theme;
  resetServer();
});
