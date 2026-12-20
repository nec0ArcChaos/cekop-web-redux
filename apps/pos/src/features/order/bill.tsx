import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { nameOfDiscount } from "@cerita-kopi/ui/order-names.ts";
import { calculate, percentOf, type Order } from "./order.ts";
import styles from "./bill.module.css";

/** The total, and how it came about if there is a discount. */
export function Bill({ order }: { order: Order }) {
  const { subtotal, discount, total } = calculate(order);
  return (
    <dl className={styles.bill}>
      {order.discount && (
        <>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatRupiah(subtotal)}</dd>
          </div>
          <div>
            <dt>{nameOfDiscount(percentOf(order.discount))}</dt>
            <dd>−{formatRupiah(discount)}</dd>
          </div>
        </>
      )}
      <div className={styles.total}>
        <dt>Total</dt>
        <dd>{formatRupiah(total)}</dd>
      </div>
    </dl>
  );
}
