import type { PaidOrder } from "../payment/payment.ts";
import styles from "./order-status.module.css";

/** Shows nothing for an order that counts. */
export function OrderStatus({ order }: { order: PaidOrder }) {
  if (!order.cancellation) return null;
  return (
    <p className={styles.status}>
      <span className={styles.cancelled}>Dibatalkan</span>
    </p>
  );
}
