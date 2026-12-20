import { Button } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { useEffect } from "react";
import { changeOf, type PaidOrder } from "../payment/payment.ts";
import { Receipt } from "./receipt.tsx";
import styles from "./paid-page.module.css";

type PaidPageProps = {
  paid: PaidOrder;
  onDone: () => void;
};

/** What comes after paying: the change and the receipt. */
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
      <Receipt paid={paid} />
    </div>
  );
}
