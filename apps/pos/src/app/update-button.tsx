import { Button } from "@cerita-kopi/ui/button.tsx";
import { useRegisterSW } from "virtual:pwa-register/react";
import styles from "./update-button.module.css";

const HOUR = 3_600_000;

/**
 * Appears when there is a new version. Loading it starts the app again, so
 * whoever is at the till chooses when.
 */
export function UpdateButton() {
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_, registration) {
      // A tablet can keep the app open for days. Without internet, the check
      // fails and the next one is an hour later.
      setInterval(() => registration?.update().catch(() => {}), HOUR);
    },
  });

  if (!ready) return null;
  return (
    <div className={styles.update} role="status">
      <p>Ada versi baru.</p>
      <Button onClick={() => updateServiceWorker()}>Perbarui</Button>
    </div>
  );
}
