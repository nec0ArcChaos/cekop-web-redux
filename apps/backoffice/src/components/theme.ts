import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const page = document.documentElement;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What this device shows. index.html sets it when the page opens. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () =>
    page.dataset.theme === "dark" ? "dark" : "light",
  );
}

/** Also remembers it, for this device only. */
export function setTheme(theme: Theme) {
  page.dataset.theme = theme;
  localStorage.setItem("theme", theme);
  listeners.forEach((listener) => listener());
}
