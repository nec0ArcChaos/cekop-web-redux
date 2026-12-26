import type { ReactNode } from "react";
import type { OrderItem } from "../order/order.ts";
import styles from "./item-check.module.css";
import marks from "./order-marks.module.css";
import { madeOf, type Progress } from "./progress.ts";

/** For ticking off the items of an open bill one by one. */
export type ItemChecks = {
  progress: Progress | undefined;
  onCheck: (item: OrderItem, ready: boolean) => void;
};

type ItemCheckProps = ItemChecks & { item: OrderItem; children: ReactNode };

export function ItemCheck({
  item,
  progress,
  onCheck,
  children,
}: ItemCheckProps) {
  const made = madeOf(progress, item.code);
  const ready = made >= item.quantity;
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={ready}
        onChange={({ target }) => onCheck(item, target.checked)}
      />
      <span className={styles.item}>
        {children}{" "}
        <span className={ready ? marks.ready : marks.waiting}>
          {ready
            ? "Selesai"
            : made > 0
              ? `${made} dari ${item.quantity} selesai`
              : "Belum jadi"}
        </span>
      </span>
    </label>
  );
}
