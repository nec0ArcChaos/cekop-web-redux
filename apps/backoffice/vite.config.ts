import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/office/",
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        // The server compares the host with the page's address to refuse
        // requests from other websites.
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "src/test/setup.ts",
    // Longer than usual, for a computer that is busy with something else.
    testTimeout: 20_000,
    expect: { poll: { timeout: 5_000 } },
  },
});
