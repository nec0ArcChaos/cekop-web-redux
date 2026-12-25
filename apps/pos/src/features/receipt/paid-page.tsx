import { Button } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { useEffect } from "react";
import { changeOf, type PaidOrder } from "../payment/payment.ts";
import { orderSheet } from "./order-sheet.ts";
import { SendReceipt } from "./send-receipt.tsx";
import { SheetView } from "./sheet-view.tsx";
import styles from "./paid-page.module.css";

type PaidPageProps = {
  paid: PaidOrder;
  onDone: () => void;
};

/** What comes after paying: the change, the receipt and sending it. */
export function PaidPage({ paid, onDone }: PaidPageProps) {
  // This and the next order start at the top, however far the last one was
  // scrolled.
  useEffect(() => {
    scrollTo(0, 0);
    return () => scrollTo(0, 0);
  }, []);

  const change = changeOf(paid);
  return (
    <div className={styles.page}>
      <div className={styles.next}>
        {change > 0 ? (
          <p>
            Kembalian <strong>{formatRupiah(change)}</strong>
          </p>
        ) : (
          <p>Pesanan tersimpan.</p>
        )}
        <Button onClick={onDone}>Pesanan baru</Button>
      </div>
      <div className={styles.receipt}>
        <SheetView sheet={orderSheet(paid)} label="Struk" main />
      </div>
      <div className={styles.send}>
        <SendReceipt paid={paid} />
      </div>
    </div>
  );
}
