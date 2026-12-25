import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Also the version of the Android app, see android/app/build.gradle.
const { version } = JSON.parse(
  readFileSync(new URL("package.json", import.meta.url), "utf8"),
);

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5174, strictPort: true },
  build: {
    // The app reads its scripts from the tablet, not over the internet, so
    // a large one still starts fast.
    chunkSizeWarningLimit: 1_000,
  },
  test: {
    environment: "jsdom",
    setupFiles: "src/test/setup.ts",
    // Longer than usual, for a computer that is busy with something else.
    testTimeout: 20_000,
    // The tests use node:sqlite, which Node still calls experimental.
    execArgv: ["--disable-warning=ExperimentalWarning"],
  },
});
