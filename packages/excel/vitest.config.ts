import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Reading a file needs DOMParser, as in the browser.
    environment: "jsdom",
    testTimeout: 20_000,
  },
});
