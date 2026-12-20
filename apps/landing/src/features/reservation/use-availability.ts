import { useEffect, useRef, useState } from "react";
import { loadAvailability, type Availability } from "./gateway";

// Phones keep a tab open for days, so an older answer is loaded again when the
// page comes back into view.
const freshFor = 5 * 60_000;

type AvailabilityState = {
  /** Null while it loads, and when the gateway cannot be reached. */
  availability: Availability | null;
  /** The form has to do without it. */
  unavailable: boolean;
};

export function useAvailability(gateway: string): AvailabilityState {
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [failed, setFailed] = useState(false);
  const [loads, setLoads] = useState(0);
  const loadedAt = useRef(0);

  useEffect(() => {
    if (!gateway) return;
    const controller = new AbortController();
    loadAvailability(gateway, controller.signal).then(
      (loaded) => {
        loadedAt.current = Date.now();
        setAvailability(loaded);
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
    availability,
    // An answer from before is still better than none.
    unavailable: !gateway || (failed && availability === null),
  };
}
