import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { serviceNames } from "@cerita-kopi/ui/order-names.ts";
import type { ReactNode } from "react";
import { calculate } from "../order/order.ts";
import { nameOf, type PaidOrder } from "../payment/payment.ts";
import styles from "./order-card.module.css";

type OrderCardProps = {
  /** Paid or not. */
  shown: Pick<PaidOrder, "number" | "order" | "cancellation">;
  /** Where it came from, such as when it was opened. */
  about: string;
  children: ReactNode;
};

/** An order with everything on it, so that nobody has to open it to look. */
export function OrderCard({ shown, about, children }: OrderCardProps) {
  const { order, cancellation } = shown;
  const total = formatRupiah(calculate(order).total);
  return (
    <li className={styles.card}>
      <div className={styles.head}>
        <h3>{nameOf(shown)}</h3>
        <p>{cancellation ? <s>{total}</s> : total}</p>
      </div>
      <p className={styles.about}>
        {about}. {serviceNames[order.service]}.
      </p>
      <ul className={styles.items}>
        {order.items.map(({ code, name, quantity }) => (
          <li key={code}>
            <b>{quantity} ×</b> {name}
          </li>
        ))}
      </ul>
      {children}
    </li>
  );
}
