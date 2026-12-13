import { CupIcon } from "./cup-icon.tsx";
import styles from "./logo.module.css";

/** Temporary logo, the same one as on the website. */
export function Logo() {
  return (
    <span className={styles.logo}>
      <CupIcon size={32} />
      Cerita Kopi
    </span>
  );
}
