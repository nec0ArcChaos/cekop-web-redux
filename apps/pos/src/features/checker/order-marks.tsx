import { isBill, type Bill } from "../bills/bill.ts";
import type { PaidOrder } from "../payment/payment.ts";
import styles from "./order-marks.module.css";
import { isReady } from "./progress.ts";

export const OpenBillMark = () => (
  <span className={styles.open}>Open bill</span>
);

/** Whether an order still has to be paid, and whether it is ready. */
export function OrderMarks({ shown }: { shown: Bill | PaidOrder }) {
  if (shown.cancellation)
    return <span className={styles.cancelled}>Dibatalkan</span>;
  return (
    <span className={styles.marks}>
      {isBill(shown) && (
        <>
          <OpenBillMark />{" "}
        </>
      )}
      {isReady(shown) ? (
        <span className={styles.ready}>Selesai</span>
      ) : (
        <span className={styles.waiting}>Belum jadi</span>
      )}
    </span>
  );
}
