import "@cerita-kopi/ui/test/dialog.ts";
import "fake-indexeddb/auto";

import { resetServer } from "@cerita-kopi/ui/test/server.ts";
import { cleanup } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, vi } from "vitest";
import { readTill } from "../features/outbox/storage.ts";

// jsdom has no layout, so it cannot scroll. Chrome returns a promise here, which
// an effect must not return.
vi.stubGlobal("scrollTo", async () => {});
Element.prototype.scrollIntoView = () => {};

afterEach(async () => {
  cleanup();
  // What was still being saved must not end up in the storage of the next test.
  await readTill().catch(() => {});
  localStorage.clear();
  indexedDB = new IDBFactory();
  delete document.documentElement.dataset.theme;
  resetServer();
});
