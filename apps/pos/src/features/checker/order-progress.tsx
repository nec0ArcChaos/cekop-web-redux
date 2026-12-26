import { Button } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { formatTime } from "../../lib/moments.ts";
import { useAccount } from "../accounts/session.ts";
import { itemsLine } from "../order/order.ts";
import type { PaidOrder } from "../payment/payment.ts";
import { OrderMarks } from "./order-marks.tsx";
import styles from "./order-progress.module.css";
import { addedLater, allMade, isReady, nothingMade } from "./progress.ts";
import { useSaveProgress } from "./use-progress.ts";

/** Whether a paid order is ready, and a button to change that. */
export function OrderProgress({ shown }: { shown: PaidOrder }) {
  const { id: orderId, order, progress, cancellation } = shown;
  const { id, name } = useAccount();
  const save = useSaveProgress();
  const ready = isReady(shown);
  const added = addedLater(shown);

  function change() {
    if (save.isPending) return;
    const next = ready ? nothingMade : allMade(order.items, { id, name });
    save.mutate({ id: orderId, progress: next });
  }

  return (
    <>
      {save.error && <Notice kind="error">{save.error.message}</Notice>}
      <div className={styles.progress}>
        <div>
          <p>
            <OrderMarks shown={shown} />
          </p>
          {ready && !cancellation && progress?.by && progress.at && (
            <p className={styles.note}>
              {formatTime(progress.at)}, oleh {progress.by.name}
            </p>
          )}
          {added.length > 0 && (
            <p className={styles.note}>Perlu dibuat: {itemsLine(added)}</p>
          )}
        </div>
        {!cancellation && (
          <Button look={ready ? "secondary" : "primary"} onClick={change}>
            {ready ? "Tandai belum jadi" : "Tandai selesai"}
          </Button>
        )}
      </div>
    </>
  );
}
