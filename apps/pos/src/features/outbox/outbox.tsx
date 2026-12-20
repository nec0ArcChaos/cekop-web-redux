import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { useQuery } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { calculate } from "../order/order.ts";
import type { WaitingOrder } from "./storage.ts";
import { useOutbox, waitingQuery } from "./use-outbox.ts";
import styles from "./outbox.module.css";

const time = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/** Sends the orders. It only shows something if that does not work. */
export function Outbox() {
  const { stuck, isPending, failure, sendAgain } = useOutbox();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={styles.status} role="status">
        {stuck.length > 0 && (
          <button type="button" onClick={() => setOpen(true)}>
            <CloudOff size={18} aria-hidden="true" />
            {stuck.length} pesanan belum terkirim
          </button>
        )}
      </div>
      {/* Not inside the bar at the top, which is always dark. */}
      {open &&
        createPortal(
          <Dialog
            title="Pesanan belum terkirim"
            compact
            onClose={() => setOpen(false)}
          >
            <div className={styles.content}>
              {stuck.length > 0 ? (
                <>
                  <p>
                    {failure
                      ? "Pesanan ini tersimpan di perangkat ini, dan terkirim sendiri begitu server bisa dihubungi. Kamu tetap bisa berjualan."
                      : "Server menolak pesanan ini, tapi pesanannya tetap tersimpan di perangkat ini. Bereskan dulu alasannya, lalu kirim lagi."}
                  </p>
                  <ul className={styles.orders}>
                    {stuck.map((order) => (
                      <OrderRow key={order.id} order={order} />
                    ))}
                  </ul>
                  <ActionButton
                    action={{ isPending, error: failure }}
                    onClick={sendAgain}
                  >
                    Kirim sekarang
                  </ActionButton>
                </>
              ) : (
                <p>Semua pesanan sudah terkirim.</p>
              )}
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}

function OrderRow({ order: paid }: { order: WaitingOrder }) {
  const { number, madeAt, order, refused } = paid;
  return (
    <li>
      <div>
        <p className={styles.number}>
          Pesanan {number}
          {order.customerName.trim() && `, ${order.customerName}`}
        </p>
        <p className={styles.small}>{time.format(madeAt)}</p>
        {refused && <p className={styles.refused}>Ditolak: {refused}</p>}
      </div>
      <p>{formatRupiah(calculate(order).total)}</p>
    </li>
  );
}

/** For the login page, because only someone who is logged in can send them. */
export function WaitingForLogin() {
  const { data: waiting = [] } = useQuery(waitingQuery);
  if (waiting.length === 0) return null;
  return (
    <p>
      {waiting.length} pesanan masih tersimpan di perangkat ini. Masuk untuk
      mengirimnya.
    </p>
  );
}
