// JavaScript, not TypeScript: the Capacitor CLI reads a .ts config with the
// TypeScript API, which TypeScript 7 no longer has.

/** @type {import("@capacitor/cli").CapacitorConfig} */
const config = {
  appId: "com.ceritakopi.kasir",
  appName: "Kasir Cerita Kopi",
  webDir: "dist",
  // Between the splash screen and the first page.
  backgroundColor: "#14275a",
  plugins: {
    // As in index.html, so that the page does not jump when it loads.
    SystemBars: { initialViewportFitValueHint: "cover" },
    // The data is not encrypted, so the plugin does not need to make a key
    // in the Android keystore each time the app starts.
    CapacitorSQLite: { androidIsEncryption: false },
  },
};

export default config;
