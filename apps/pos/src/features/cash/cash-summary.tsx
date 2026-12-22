import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import type { compareCash } from "./cash.ts";
import styles from "./cash-summary.module.css";

type CashSummaryProps = { cash: ReturnType<typeof compareCash> };

/** What should be in the drawer, and what was counted. */
export function CashSummary({ cash }: CashSummaryProps) {
  const { opening, closing, sold, expected, difference } = cash;
  return (
    <dl className={styles.rows}>
      {opening && <Row name="Uang awal" amount={opening.amount} />}
      <Row name="Penjualan tunai" amount={sold} />
      {expected !== undefined && <Row name="Seharusnya" amount={expected} />}
      {closing && <Row name="Dihitung" amount={closing.amount} />}
      {difference !== undefined && (
        <div className={difference === 0 ? styles.right : styles.wrong}>
          <dt>Selisih</dt>
          <dd>{nameOfDifference(difference)}</dd>
        </div>
      )}
    </dl>
  );
}

function nameOfDifference(difference: number): string {
  if (difference === 0) return "Pas";
  return `${difference < 0 ? "Kurang" : "Lebih"} ${formatRupiah(Math.abs(difference))}`;
}

const Row = ({ name, amount }: { name: string; amount: number }) => (
  <div>
    <dt>{name}</dt>
    <dd>{formatRupiah(amount)}</dd>
  </div>
);
