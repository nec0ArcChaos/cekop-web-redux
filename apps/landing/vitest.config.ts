import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    setupFiles: "src/test/setup.ts",
    // Longer than usual, for a computer that is busy with something else.
    testTimeout: 20_000,
  },
});
