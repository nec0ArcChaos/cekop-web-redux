import { useSyncExternalStore } from "react";
import { today } from "./dates.ts";

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 30_000);
  return () => clearInterval(timer);
}

/** Today's date in the café. It changes at midnight if the page stays open. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, today);
}
