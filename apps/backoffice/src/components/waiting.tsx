import styles from "./waiting.module.css";

/** Only appears after half a second, so quick pages do not flicker. */
export function Waiting() {
  return (
    <p className={styles.waiting} role="status">
      Sebentar ya…
    </p>
  );
}
