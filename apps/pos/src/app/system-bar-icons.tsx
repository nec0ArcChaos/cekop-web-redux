import {
  Capacitor,
  SystemBars,
  SystemBarsStyle,
  SystemBarType,
} from "@capacitor/core";
import { type Theme, useTheme } from "@cerita-kopi/ui/theme.ts";
import { useEffect, useSyncExternalStore } from "react";

// How many things on the screen are dark under the status bar.
let darkTops = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function count(change: number) {
  darkTops += change;
  listeners.forEach((listener) => listener());
}

/**
 * Makes the clock and icons at the top of an Android screen, and the bar at
 * the bottom, readable on the page, which reaches under both.
 */
export function SystemBarIcons() {
  const theme = useTheme();
  const darkTop = useSyncExternalStore(subscribe, () => darkTops > 0);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    show(SystemBarType.StatusBar, darkTop ? "dark" : theme);
    show(SystemBarType.NavigationBar, theme);
  }, [darkTop, theme]);
  return null;
}

/** For something under the status bar that is dark in both themes. */
export function DarkTop() {
  useEffect(() => {
    count(1);
    return () => count(-1);
  }, []);
  return null;
}

function show(bar: SystemBarType, behind: Theme) {
  // "Dark" is the style for a dark background, so it means light icons.
  const style =
    behind === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  SystemBars.setStyle({ bar, style }).catch(() => {});
}
