import { useSyncExternalStore } from "react";

const MINUTE = 60_000;

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, MINUTE / 2);
  return () => clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / MINUTE) * MINUTE;
const unknownAtBuildTime = () => null;

/**
 * The current time to the minute. It is null in the exported HTML, because the
 * page may be opened weeks after it was built.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, currentMinute, unknownAtBuildTime);
}
