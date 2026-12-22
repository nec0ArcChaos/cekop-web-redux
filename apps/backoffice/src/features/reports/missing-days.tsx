import { Link } from "react-router";
import { formatShortDate } from "../../lib/dates.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import styles from "./missing-days.module.css";

/** More would make a long row of links. */
const shown = 6;

/** Days that nobody imported, which makes the totals too low. */
export function MissingDays({ dates }: { dates: string[] }) {
  const { permissions } = useUser();
  const canImport = permissions.includes("sales");
  const latest = dates.toReversed();
  const rest = latest.length - shown;

  return (
    <div className={styles.missing}>
      <p>
        {formatNumber(dates.length)} hari belum diimpor, jadi angkanya bisa
        lebih kecil dari yang sebenarnya.
      </p>
      <ul>
        {latest.slice(0, shown).map((date) => (
          <li key={date}>
            {canImport ? (
              <Link to={`/penjualan/${date}`}>{formatShortDate(date)}</Link>
            ) : (
              formatShortDate(date)
            )}
          </li>
        ))}
        {rest > 0 && <li>dan {formatNumber(rest)} hari lagi</li>}
      </ul>
    </div>
  );
}
