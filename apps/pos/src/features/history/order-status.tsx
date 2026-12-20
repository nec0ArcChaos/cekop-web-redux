import type { HistoryOrder } from "./use-history.ts";
import styles from "./order-status.module.css";

/** Shows nothing for an order that counts and that the server has. */
export function OrderStatus({ order }: { order: HistoryOrder }) {
  const { cancellation, unsent } = order;
  if (!cancellation && !unsent) return null;
  return (
    <p className={styles.status}>
      {cancellation && <span className={styles.cancelled}>Dibatalkan</span>}
      {unsent && <span className={styles.unsent}>Belum terkirim</span>}
    </p>
  );
}
