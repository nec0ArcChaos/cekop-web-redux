import styles from "./message-bubble.module.css";

/** A message as the customer will read it. */
export function MessageBubble({ children }: { children: string }) {
  return <p className={styles.message}>{children}</p>;
}
