import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { matches } from "@cerita-kopi/ui/menu/choices.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { SearchField } from "@cerita-kopi/ui/search-field.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useState } from "react";
import { useToday } from "../../lib/day.ts";
import { formatTime } from "../../lib/moments.ts";
import { isBill, type Bill } from "../bills/bill.ts";
import { openedSince } from "../bills/opened-since.ts";
import { useBills } from "../bills/use-bill.ts";
import { useHistory } from "../history/use-history.ts";
import { calculate, itemsLine } from "../order/order.ts";
import { nameOf, type PaidOrder } from "../payment/payment.ts";
import { OrderMarks } from "./order-marks.tsx";
import styles from "./orders-page.module.css";
import { addedLater } from "./progress.ts";

/** The open bills and the orders of today in one list. */
export function OrdersPage() {
  const bills = useBills(useToday());
  const history = useHistory();
  const [search, setSearch] = useState("");
  usePageTitle("Pesanan");

  const all = [...bills.open, ...bills.cancelled, ...history.orders].sort(
    (a, b) => timeOf(b) - timeOf(a),
  );
  const found = all.filter(({ order }) => matches(order.customerName, search));
  const error = bills.error ?? history.error;

  return (
    <div className={styles.page}>
      <div>
        <h1>Pesanan</h1>
        <p className={styles.intro}>
          Pesanan hari ini dan open bill, yang terbaru di atas.
        </p>
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      {bills.isPending || history.isPending ? (
        <Waiting />
      ) : all.length === 0 ? (
        <p>Belum ada pesanan hari ini.</p>
      ) : (
        <>
          <SearchField
            label="Cari nama pelanggan"
            value={search}
            onChange={setSearch}
          />
          {found.length === 0 ? (
            <p>Tidak ada pesanan dengan nama itu.</p>
          ) : (
            <LinkList>
              {found.map((shown) => (
                <OrderRow key={shown.id} shown={shown} />
              ))}
            </LinkList>
          )}
        </>
      )}
    </div>
  );
}

const timeOf = (shown: Bill | PaidOrder) =>
  (isBill(shown) ? shown.openedAt : shown.madeAt).getTime();

function OrderRow({ shown }: { shown: Bill | PaidOrder }) {
  const { id, order, cancellation } = shown;
  const total = formatRupiah(calculate(order).total);
  const added = cancellation ? [] : addedLater(shown);
  return (
    <LinkRow
      to={isBill(shown) ? `/pesanan/bill/${id}` : `/pesanan/${id}`}
      title={
        <span className={styles.title}>
          {nameOf(shown)} <OrderMarks shown={shown} />
        </span>
      }
      value={cancellation ? <s>{total}</s> : total}
    >
      <p>{isBill(shown) ? billLine(shown) : paidLine(shown)}</p>
      <p>{itemsLine(order.items)}</p>
      {added.length > 0 && <p>Perlu dibuat: {itemsLine(added)}</p>}
    </LinkRow>
  );
}

/** "14.02, belum dibayar, oleh Sari" */
const billLine = (bill: Bill) =>
  `${openedSince(bill)}, ${bill.cancellation ? "tidak" : "belum"} dibayar, oleh ${bill.openedBy.name}`;

/** "14.02, Tunai, oleh Sari" */
const paidLine = ({ madeAt, payment, cashier }: PaidOrder) =>
  `${formatTime(madeAt)}, ${paymentNames[payment.method]}, oleh ${cashier.name}`;
