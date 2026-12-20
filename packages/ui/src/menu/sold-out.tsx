import styles from "./sold-out.module.css";

/** Stands out, because it matters to everyone who takes orders. */
export function SoldOut() {
  return <span className={styles.soldOut}>Habis</span>;
}
