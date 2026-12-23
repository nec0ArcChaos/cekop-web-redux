import type { Finance, FinanceTotals } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber } from "../../lib/numbers.ts";
import styles from "./summary.module.css";

/** What each part of the business earned, spent and kept, and both together. */
export function Summary({ finance }: { finance: Finance }) {
  const { total, cafe, reservations, paidReservations } = finance;
  return (
    <div className={styles.summary}>
      <Part title="Total" totals={total} whole />
      <Part
        title="Kafe"
        totals={cafe}
        note="Pemasukan dari penjualan yang diimpor, setelah diskon."
      />
      <Part
        title="Reservasi"
        totals={reservations}
        note={`${formatNumber(paidReservations)} reservasi dibayar, dihitung pada hari bayarnya.`}
      />
    </div>
  );
}

type PartProps = {
  title: string;
  totals: FinanceTotals;
  note?: string;
  whole?: boolean;
};

function Part({ title, totals, note, whole }: PartProps) {
  const { income, expenses, profit } = totals;
  return (
    <section className={whole ? `${styles.part} ${styles.whole}` : styles.part}>
      <h2>{title}</h2>
      <dl>
        <div>
          <dt>Pemasukan</dt>
          <dd>{formatRupiah(income)}</dd>
        </div>
        <div>
          <dt>Pengeluaran</dt>
          <dd>{formatRupiah(expenses)}</dd>
        </div>
        <div className={styles.profit}>
          <dt>{profit < 0 ? "Rugi" : "Profit"}</dt>
          <dd>{formatRupiah(Math.abs(profit))}</dd>
        </div>
      </dl>
      {note && <p className={styles.note}>{note}</p>}
    </section>
  );
}
