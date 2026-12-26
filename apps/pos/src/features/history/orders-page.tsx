import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import type { ReactNode } from "react";
import { useToday } from "../../lib/day.ts";
import { formatTime } from "../../lib/moments.ts";
import { BillCard } from "../bills/bill-card.tsx";
import { useBills } from "../bills/use-bill.ts";
import { calculate } from "../order/order.ts";
import { nameOf, type PaidOrder } from "../payment/payment.ts";
import { OrderStatus } from "./order-status.tsx";
import styles from "./orders-page.module.css";
import { useHistory } from "./use-history.ts";

export function OrdersPage() {
  const bills = useBills(useToday());
  const paid = useHistory();
  usePageTitle("Pesanan");

  const error = bills.error ?? paid.error;
  return (
    <div className={styles.page}>
      <div>
        <h1>Pesanan</h1>
        <p className={styles.intro}>
          Open bill, dan pesanan yang sudah dibayar hari ini.
        </p>
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      {bills.isPending || paid.isPending ? (
        <Waiting />
      ) : (
        <>
          <Group title="Open bill" empty="Tidak ada open bill.">
            {bills.open.length > 0 && (
              <ul className={styles.cards}>
                {bills.open.map((bill) => (
                  <BillCard key={bill.id} bill={bill} />
                ))}
              </ul>
            )}
          </Group>
          <Group title="Sudah dibayar" empty="Belum ada pesanan hari ini.">
            {paid.orders.length > 0 && (
              <LinkList>
                {paid.orders.map((order) => (
                  <OrderRow key={order.id} order={order} />
                ))}
              </LinkList>
            )}
          </Group>
          {bills.cancelled.length > 0 && (
            <Group title="Open bill dibatalkan">
              <ul className={styles.cards}>
                {bills.cancelled.map((bill) => (
                  <BillCard key={bill.id} bill={bill} />
                ))}
              </ul>
            </Group>
          )}
        </>
      )}
    </div>
  );
}

type GroupProps = { title: string; empty?: string; children: ReactNode };

function Group({ title, empty, children }: GroupProps) {
  return (
    <section className={styles.group} aria-label={title}>
      <h2>{title}</h2>
      {children || <p className={styles.intro}>{empty}</p>}
    </section>
  );
}

function OrderRow({ order: past }: { order: PaidOrder }) {
  const { id, madeAt, cashier, order, payment, cancellation } = past;
  const total = formatRupiah(calculate(order).total);
  return (
    <LinkRow
      to={`/pesanan/${id}`}
      title={nameOf(past)}
      value={cancellation ? <s>{total}</s> : total}
    >
      <p>
        {formatTime(madeAt)}, {paymentNames[payment.method]}, oleh{" "}
        {cashier.name}
      </p>
      <p>
        {order.items
          .map(({ name, quantity }) => `${quantity} × ${name}`)
          .join(" + ")}
      </p>
      <OrderStatus order={past} />
    </LinkRow>
  );
}
