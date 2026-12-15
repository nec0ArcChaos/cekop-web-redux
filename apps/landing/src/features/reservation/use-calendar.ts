import { useEffect, useRef, useState } from "react";
import { loadCalendar, type Calendar } from "./gateway";

// Phones keep a tab open for days, so an older calendar is loaded again when
// the page comes back into view.
const freshFor = 5 * 60_000;

type CalendarState = {
  /** Null while it loads, and when the gateway cannot be reached. */
  calendar: Calendar | null;
  /** The form has to do without it. */
  unavailable: boolean;
  /** For when the gateway says that a day changed. */
  reload: () => void;
};

export function useCalendar(gateway: string): CalendarState {
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [failed, setFailed] = useState(false);
  const [loads, setLoads] = useState(0);
  const loadedAt = useRef(0);

  useEffect(() => {
    if (!gateway) return;
    const controller = new AbortController();
    loadCalendar(gateway, controller.signal).then(
      (loaded) => {
        loadedAt.current = Date.now();
        setCalendar(loaded);
        setFailed(false);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      },
    );
    return () => controller.abort();
  }, [gateway, loads]);

  useEffect(() => {
    if (!gateway) return;
    function loadIfOld() {
      const old = Date.now() - loadedAt.current > freshFor;
      if (document.visibilityState === "visible" && old) {
        setLoads((count) => count + 1);
      }
    }
    document.addEventListener("visibilitychange", loadIfOld);
    return () => document.removeEventListener("visibilitychange", loadIfOld);
  }, [gateway]);

  return {
    calendar,
    // A calendar that was loaded before is still better than none.
    unavailable: !gateway || (failed && calendar === null),
    reload: () => setLoads((count) => count + 1),
  };
}
