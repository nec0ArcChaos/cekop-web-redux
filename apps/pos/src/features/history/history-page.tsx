import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { formatTime } from "../../lib/moments.ts";
import { calculate } from "../order/order.ts";
import { nameOf } from "../payment/payment.ts";
import { OrderStatus } from "./order-status.tsx";
import { useHistory, type HistoryOrder } from "./use-history.ts";
import styles from "./history-page.module.css";

export function HistoryPage() {
  const { orders, isPending, incomplete } = useHistory();
  usePageTitle("Riwayat");

  return (
    <div className={styles.page}>
      <div>
        <h1>Riwayat</h1>
        <p className={styles.intro}>Pesanan hari ini, yang terakhir di atas.</p>
      </div>
      {incomplete && (
        <p>
          Server belum bisa dihubungi, jadi pesanan dari perangkat lain mungkin
          belum ada di sini.
        </p>
      )}
      {isPending && <Waiting />}
      {!isPending && orders.length === 0 && <p>Belum ada pesanan hari ini.</p>}
      {!isPending && orders.length > 0 && (
        <LinkList>
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </LinkList>
      )}
    </div>
  );
}

function OrderRow({ order: past }: { order: HistoryOrder }) {
  const { id, madeAt, cashier, order, payment, cancellation } = past;
  const total = formatRupiah(calculate(order).total);
  return (
    <LinkRow
      to={`/riwayat/${id}`}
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
