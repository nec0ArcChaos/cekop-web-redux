import type { compareCash } from "./cash.ts";
import { cashRows } from "./cash-rows.ts";
import styles from "./cash-summary.module.css";

type CashSummaryProps = { cash: ReturnType<typeof compareCash> };

/** What should be in the drawer, and what was counted. */
export function CashSummary({ cash }: CashSummaryProps) {
  return (
    <dl className={styles.rows}>
      {cashRows(cash).map(({ name, value, outcome }) => (
        <div key={name} className={outcome && styles[outcome]}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
