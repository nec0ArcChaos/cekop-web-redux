import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useState } from "react";
import { useParams } from "react-router";
import { formatTime } from "../../lib/moments.ts";
import { calculate } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { orderSheet } from "../receipt/order-sheet.ts";
import { SendReceipt } from "../receipt/send-receipt.tsx";
import { SheetView } from "../receipt/sheet-view.tsx";
import { CancelOrderWindow } from "./cancel-order-window.tsx";
import { OrderStatus } from "./order-status.tsx";
import { useCancelOrder } from "./use-cancel-order.ts";
import { useHistory } from "./use-history.ts";
import styles from "./past-order-page.module.css";

export function PastOrderPage() {
  const { id } = useParams();
  const { orders, isPending } = useHistory();
  const order = orders.find((one) => one.id === id);
  usePageTitle("Riwayat");

  if (!order && isPending) return <Waiting />;
  return (
    <div className={styles.page}>
      {order ? (
        <ShowOrder order={order} />
      ) : (
        <>
          <div>
            <BackLink />
          </div>
          <p>Pesanan ini tidak ada di riwayat hari ini.</p>
        </>
      )}
    </div>
  );
}

const BackLink = () => (
  <ButtonLink look="secondary" to="/riwayat">
    Kembali
  </ButtonLink>
);

function ShowOrder({ order }: { order: PaidOrder }) {
  const { cancellation } = order;
  const { total } = calculate(order.order);
  const cancel = useCancelOrder(order);
  const [asking, setAsking] = useState(false);

  return (
    <>
      <div className={styles.buttons}>
        <BackLink />
        {!cancellation && (
          <Button look="secondary" onClick={() => setAsking(true)}>
            Batalkan pesanan
          </Button>
        )}
      </div>
      {cancel.error && <Notice kind="error">{cancel.error.message}</Notice>}
      <OrderStatus order={order} />
      {cancellation && (
        <p>
          {cancellation.reason}
          <span className={styles.by}>
            Oleh {cancellation.by.name}, {formatTime(cancellation.at)}
          </span>
        </p>
      )}
      <SheetView sheet={orderSheet(order)} label="Struk" main />
      {!cancellation && <SendReceipt paid={order} />}
      {asking && (
        <CancelOrderWindow
          number={order.number}
          // If it fails, the page shows why.
          onCancel={(reason) => cancel.mutateAsync(reason).catch(() => {})}
          onClose={() => setAsking(false)}
        >
          {total > 0 && (
            <p>
              Jangan lupa kembalikan <strong>{formatRupiah(total)}</strong> ke
              pelanggan.
            </p>
          )}
        </CancelOrderWindow>
      )}
    </>
  );
}
