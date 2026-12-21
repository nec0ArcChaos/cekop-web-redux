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
  localStorage.setItem("theme", theme);
  const change = () => {
    page.dataset.theme = theme;
    listeners.forEach((listener) => listener());
  };
  // The browser fades from a picture of the old look to the new one. That is
  // much lighter than a transition on every color. See global.css.
  if (document.startViewTransition) document.startViewTransition(change);
  else change();
}
