import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useState } from "react";
import { useParams } from "react-router";
import { OrderProgress } from "../checker/order-progress.tsx";
import { calculate } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { orderSheet } from "../receipt/order-sheet.ts";
import { SendReceipt } from "../receipt/send-receipt.tsx";
import { SheetView } from "../receipt/sheet-view.tsx";
import { CancelOrderWindow } from "./cancel-order-window.tsx";
import { CancelledBecause } from "./cancelled-because.tsx";
import { useCancelOrder } from "./use-cancel-order.ts";
import { useHistory } from "./use-history.ts";
import styles from "./past-order-page.module.css";

export function PastOrderPage() {
  const { id } = useParams();
  const { orders, isPending } = useHistory();
  const order = orders.find((one) => one.id === id);
  usePageTitle("Pesanan");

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
          <p>Pesanan ini tidak ditemukan di daftar pesanan hari ini.</p>
        </>
      )}
    </div>
  );
}

const BackLink = () => (
  <ButtonLink look="secondary" to="/pesanan">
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
      <OrderProgress shown={order} />
      {cancellation && <CancelledBecause cancellation={cancellation} />}
      <SheetView sheet={orderSheet(order)} label="Struk" main />
      {!cancellation && <SendReceipt paid={order} />}
      {asking && (
        <CancelOrderWindow
          number={order.number}
          explanation="Pesanan ini tidak lagi dihitung dalam penjualan, tetapi catatannya tetap tersimpan."
          // If it fails, the page shows why.
          onCancel={(reason) => cancel.mutateAsync(reason).catch(() => {})}
          onClose={() => setAsking(false)}
        >
          {total > 0 && (
            <p>
              Kembalikan uang sebesar <strong>{formatRupiah(total)}</strong> ke
              pelanggan.
            </p>
          )}
        </CancelOrderWindow>
      )}
    </>
  );
}
