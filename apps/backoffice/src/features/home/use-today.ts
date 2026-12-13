import { useSyncExternalStore } from "react";

const longDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "Asia/Jakarta",
});

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 30_000);
  return () => clearInterval(timer);
}

/** Today's date in words. It changes at midnight if the page stays open. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => longDate.format(Date.now()));
}
