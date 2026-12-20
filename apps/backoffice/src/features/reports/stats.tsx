import type { Report } from "@cerita-kopi/api";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { formatLongDate, formatPeriod } from "../../lib/dates.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber, sum } from "../../lib/numbers.ts";
import type { Span } from "./periods.ts";
import styles from "./stats.module.css";

type StatsProps = {
  report: Report;
  /** The same number of days in the period before. */
  earlier: Report;
  earlierSpan: Span;
};

/** The totals of the period, compared with the one before. */
export function Stats({ report, earlier, earlierSpan }: StatsProps) {
  const now = totalsOf(report);
  const before = totalsOf(earlier);
  const { firstDay = "" } = report;
  const compared = {
    when: formatPeriod(earlierSpan.from, earlierSpan.to),
    recorded: before.recorded,
    // Then the period before has fewer days to count, so it looks smaller.
    startedOn: firstDay > earlierSpan.from ? firstDay : undefined,
  };

  return (
    <div className={styles.stats}>
      <Stat label="Pemasukan" value={formatRupiah(now.total)}>
        <Change
          now={now.total}
          before={before.total}
          format={formatRupiah}
          {...compared}
        />
      </Stat>
      <Stat label="Terjual" value={formatNumber(now.quantity)}>
        <Change
          now={now.quantity}
          before={before.quantity}
          format={formatNumber}
          {...compared}
        />
      </Stat>
      <Stat
        label="Rata-rata per hari"
        value={formatRupiah(
          now.recorded > 0 ? Math.round(now.total / now.recorded) : 0,
        )}
      >
        <p>Dari {formatNumber(now.recorded)} hari yang ada catatannya.</p>
      </Stat>
    </div>
  );
}

function totalsOf({ days }: Report) {
  return {
    total: sum(days.map((day) => day.total)),
    quantity: sum(days.map((day) => day.quantity)),
    recorded: days.filter((day) => day.recorded).length,
  };
}

type StatProps = { label: string; value: string; children: ReactNode };

function Stat({ label, value, children }: StatProps) {
  return (
    <section className={styles.stat}>
      <h2>{label}</h2>
      <p className={styles.value}>{value}</p>
      <div className={styles.note}>{children}</div>
    </section>
  );
}

type ChangeProps = {
  now: number;
  before: number;
  format: (amount: number) => string;
  /** Such as "1–15 November 2026". */
  when: string;
  /** Days filled in then. Without any, there is nothing to compare with. */
  recorded: number;
  /** When the records start, if that is during the period before. */
  startedOn?: string;
};

/** "Naik 12% dari Rp 1.200.000 di 1–15 November 2026." */
function Change(props: ChangeProps) {
  const { now, before, format, when, recorded, startedOn } = props;
  if (recorded === 0) return <p>Belum ada catatan di {when}.</p>;

  const started =
    startedOn && ` Catatannya baru mulai ${formatLongDate(startedOn)}.`;
  if (now === before) {
    return (
      <p>
        Sama seperti di {when}.{started}
      </p>
    );
  }
  const up = now > before;
  const Icon = up ? TrendingUp : TrendingDown;
  const percent =
    before > 0
      ? ` ${formatNumber(Math.round((Math.abs(now - before) / before) * 100))}%`
      : "";
  return (
    <p className={styles.change}>
      <Icon size={16} aria-hidden="true" />
      <span>
        {up ? "Naik" : "Turun"}
        {percent} dari {format(before)} di {when}.{started}
      </span>
    </p>
  );
}
