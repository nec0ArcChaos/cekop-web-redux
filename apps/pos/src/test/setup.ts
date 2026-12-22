import "@cerita-kopi/ui/test/dialog.ts";
import "fake-indexeddb/auto";

import { cleanup, configure } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, vi } from "vitest";
import { settled } from "../features/storage/storage.ts";

// Every page reads the storage first, which takes longer on a busy computer.
configure({ asyncUtilTimeout: 5_000 });

// jsdom has no layout, so it cannot scroll. Chrome returns a promise here, which
// an effect must not return.
vi.stubGlobal("scrollTo", async () => {});
Element.prototype.scrollIntoView = () => {};

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  // What was still being saved must not end up in the storage of the next test.
  await settled();
  localStorage.clear();
  indexedDB = new IDBFactory();
  delete document.documentElement.dataset.theme;
});
