import type { KeyName } from "@cerita-kopi/api";
import styles from "./key-code.module.css";

/** The code of a cashier key, on one line. */
export function KeyCode({ code }: { code: string }) {
  return <span className={styles.code}>{code}</span>;
}

/** "Kasir, Tablet kasir (1A2B-3C4D-5E6F-7A8B)", or that it was filled in by hand. */
export function SourceOf({ cashierKey }: { cashierKey?: KeyName }) {
  if (!cashierKey) return "Diisi manual";
  return (
    <>
      Kasir, {cashierKey.name}{" "}
      <span className={styles.code}>({cashierKey.code})</span>
    </>
  );
}
