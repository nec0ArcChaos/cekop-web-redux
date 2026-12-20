import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const base = "/pos/";
const proxy = {
  "/api": {
    target: "http://127.0.0.1:8080",
    // The server compares the host with the page's address to refuse requests
    // from other websites.
    changeOrigin: false,
  },
};

export default defineConfig({
  base,
  plugins: [
    react(),
    // Makes the website an app that can be installed and opens without internet.
    VitePWA({
      // A new version waits until someone says yes, see update-button.tsx.
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        id: base,
        name: "Kasir Cerita Kopi",
        short_name: "Kasir",
        description: "Kasir untuk staf Cerita Kopi",
        lang: "id",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#14275a",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{html,js,css,svg,woff2}"],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: { port: 5174, strictPort: true, proxy },
  preview: { port: 5174, strictPort: true, proxy },
  test: {
    environment: "jsdom",
    setupFiles: "src/test/setup.ts",
    // Longer than usual, for a computer that is busy with something else.
    testTimeout: 20_000,
  },
});
