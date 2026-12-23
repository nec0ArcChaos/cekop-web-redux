import type { ExpenseTotal } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import styles from "./expense-categories.module.css";

/** What was spent on each category, the most first. */
export function ExpenseCategories({ totals }: { totals: ExpenseTotal[] }) {
  if (!totals.length) return <p>Belum ada pengeluaran.</p>;
  return (
    <ul className={styles.list}>
      {totals.map(({ category, cafe, reservations, total }) => (
        <li key={category}>
          <p className={styles.name}>{category}</p>
          <p className={styles.total}>{formatRupiah(total)}</p>
          <p className={styles.parts}>
            Kafe {formatRupiah(cafe)} · Reservasi {formatRupiah(reservations)}
          </p>
        </li>
      ))}
    </ul>
  );
}
