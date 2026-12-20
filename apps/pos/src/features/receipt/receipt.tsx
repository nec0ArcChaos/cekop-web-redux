import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { paymentNames, serviceNames } from "@cerita-kopi/ui/order-names.ts";
import { Bill } from "../order/bill.tsx";
import { calculate } from "../order/order.ts";
import { changeOf, type PaidOrder } from "../payment/payment.ts";
import styles from "./receipt.module.css";

// The time in the café, also if the tablet is set to another time zone.
const moment = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export function Receipt({ paid }: { paid: PaidOrder }) {
  const { number, cashier, madeAt, order, payment } = paid;
  const { total } = calculate(order);

  return (
    <section className={styles.receipt} aria-label="Struk">
      <div className={styles.header}>
        <p>Cerita Kopi</p>
        <h1>Pesanan {number}</h1>
        <p className={styles.small}>{moment.format(madeAt)}</p>
      </div>
      <dl className={styles.rows}>
        {order.customerName.trim() && (
          <Row name="Nama" value={order.customerName} />
        )}
        <Row name="Kasir" value={cashier.name} />
        <Row name="Pesanan" value={serviceNames[order.service]} />
      </dl>
      <ul className={styles.items} aria-label="Isi pesanan">
        {order.items.map(({ id, name, quantity, price }) => (
          <li key={id}>
            <div>
              <p>{name}</p>
              <p className={styles.small}>
                {quantity} × {formatRupiah(price)}
              </p>
            </div>
            <p>{formatRupiah(quantity * price)}</p>
          </li>
        ))}
      </ul>
      <Bill order={order} />
      {total > 0 && (
        <dl className={styles.rows}>
          {payment.method === "cash" ? (
            <>
              <Row
                name={paymentNames.cash}
                value={formatRupiah(payment.received)}
              />
              <Row name="Kembalian" value={formatRupiah(changeOf(paid))} />
            </>
          ) : (
            <Row name={paymentNames.qris} value={formatRupiah(total)} />
          )}
        </dl>
      )}
      <p className={styles.thanks}>Terima kasih sudah mampir!</p>
    </section>
  );
}

const Row = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);
