import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { kindNames } from "@cerita-kopi/ui/cash.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { useQuery } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { formatMoment } from "../../lib/moments.ts";
import { calculate } from "../order/order.ts";
import { nameOf } from "../payment/payment.ts";
import type { WaitingCount, WaitingOrder } from "./storage.ts";
import { useOutbox, waitingCountsQuery, waitingQuery } from "./use-outbox.ts";
import styles from "./outbox.module.css";

/** Sends orders and cash counts. It only shows something if that does not work. */
export function Outbox() {
  const { stuck, isPending, failure, sendAgain } = useOutbox();
  const { orders, counts } = stuck;
  const waiting = howMany(orders, counts);
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={styles.status} role="status">
        {waiting && (
          <button type="button" onClick={() => setOpen(true)}>
            <CloudOff size={18} aria-hidden="true" />
            {waiting} belum terkirim
          </button>
        )}
      </div>
      {/* Not inside the bar at the top, which is always dark. */}
      {open &&
        createPortal(
          <Dialog title="Belum terkirim" compact onClose={() => setOpen(false)}>
            <div className={styles.content}>
              {waiting ? (
                <>
                  <p>
                    {failure
                      ? "Semuanya tersimpan di perangkat ini, dan terkirim sendiri begitu server bisa dihubungi. Kamu tetap bisa berjualan."
                      : "Server menolaknya, tapi semuanya tetap tersimpan di perangkat ini. Bereskan dulu alasannya, lalu kirim lagi."}
                  </p>
                  <ul className={styles.waiting}>
                    {orders.map((order) => (
                      <OrderRow key={order.id} order={order} />
                    ))}
                    {counts.map((count) => (
                      <CountRow key={count.id} count={count} />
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
                <p>Semuanya sudah terkirim.</p>
              )}
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}

function OrderRow({ order: paid }: { order: WaitingOrder }) {
  const { madeAt, order, cancellation, refused } = paid;
  return (
    <li>
      <div>
        <p className={styles.number}>{nameOf(paid)}</p>
        <p className={styles.small}>{formatMoment(madeAt)}</p>
        {cancellation && (
          <p className={styles.small}>Dibatalkan: {cancellation.reason}</p>
        )}
        {refused && <p className={styles.refused}>Ditolak: {refused}</p>}
      </div>
      <p>{formatRupiah(calculate(order).total)}</p>
    </li>
  );
}

function CountRow({ count }: { count: WaitingCount }) {
  const { kind, amount, at, refused } = count;
  return (
    <li>
      <div>
        <p className={styles.number}>Kas, {kindNames[kind].toLowerCase()}</p>
        <p className={styles.small}>{formatMoment(at)}</p>
        {refused && <p className={styles.refused}>Ditolak: {refused}</p>}
      </div>
      <p>{formatRupiah(amount)}</p>
    </li>
  );
}

/** "2 pesanan dan 1 hitungan kas", or nothing if there are none. */
const howMany = (orders: WaitingOrder[], counts: WaitingCount[]) =>
  [
    orders.length > 0 && `${orders.length} pesanan`,
    counts.length > 0 && `${counts.length} hitungan kas`,
  ]
    .filter(Boolean)
    .join(" dan ");

/** For the login page, because only someone who is logged in can send them. */
export function WaitingForLogin() {
  const { data: orders = [] } = useQuery(waitingQuery);
  const { data: counts = [] } = useQuery(waitingCountsQuery);
  const waiting = howMany(orders, counts);
  if (!waiting) return null;
  return (
    <p>{waiting} masih tersimpan di perangkat ini. Masuk untuk mengirimnya.</p>
  );
}
