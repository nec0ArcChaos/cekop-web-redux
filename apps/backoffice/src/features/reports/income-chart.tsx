import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatCompact, formatNumber } from "../../lib/numbers.ts";
import { ticksFor } from "./ticks.ts";
import type { BucketTotal } from "./totals.ts";
import styles from "./income-chart.module.css";

/** The income per day, week or month, one bar each. */
export function IncomeChart({ buckets }: { buckets: BucketTotal[] }) {
  const [active, setActive] = useState<number>();
  const plot = useRef<HTMLDivElement>(null);
  const past = buckets.filter((bucket) => !bucket.future);
  const lastPast = past.length - 1;
  const ticks = ticksFor(Math.max(0, ...past.map((bucket) => bucket.total)));
  const top = ticks.at(-1) || 1;
  const height = (amount: number) => `${(amount / top) * 100}%`;
  const showsMissing = past.some(isUnfilled);
  const columns = {
    gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
  };

  function pointAt(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * buckets.length);
    setActive(index >= 0 && index <= lastPast ? index : undefined);
  }

  function move(event: KeyboardEvent<HTMLElement>) {
    const steps: Record<string, number> = {
      ArrowLeft: (active ?? 0) - 1,
      ArrowRight: (active ?? 0) + 1,
      Home: 0,
      End: lastPast,
    };
    if (!(event.key in steps)) return;
    event.preventDefault();
    setActive(Math.min(Math.max(steps[event.key], 0), lastPast));
  }

  return (
    <figure className={styles.chart}>
      <div className={styles.readout} aria-live="polite">
        {active === undefined ? (
          <p className={styles.hint}>
            Arahkan ke grafik atau ketuk batangnya untuk melihat angkanya.
          </p>
        ) : (
          <Readout
            bucket={buckets[active]}
            place={(active + 0.5) / buckets.length}
            plot={plot}
          />
        )}
      </div>
      <div className={styles.yAxis} aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={{ bottom: height(tick) }}>
            {formatCompact(tick)}
          </span>
        ))}
      </div>
      <div
        ref={plot}
        className={styles.plot}
        style={columns}
        tabIndex={0}
        role="group"
        aria-label="Grafik pemasukan. Pakai panah kiri dan kanan untuk melihat angkanya."
        data-active={active !== undefined || undefined}
        onPointerDown={pointAt}
        onPointerMove={pointAt}
        onPointerLeave={(event) => {
          // A finger leaves when it is lifted, but the number should stay.
          if (event.pointerType === "mouse") setActive(undefined);
        }}
        onKeyDown={move}
        onFocus={() => setActive((index) => index ?? lastPast)}
        onBlur={() => setActive(undefined)}
      >
        {ticks.map((tick) => (
          <span
            key={tick}
            className={styles.gridline}
            style={{ bottom: height(tick) }}
          />
        ))}
        {buckets.map((bucket, i) => (
          <div
            key={bucket.first}
            className={styles.column}
            data-active={i === active || undefined}
          >
            {isUnfilled(bucket) && !bucket.future ? (
              <span className={styles.missing} />
            ) : (
              <span
                className={styles.bar}
                style={{ height: height(bucket.total) }}
              />
            )}
          </div>
        ))}
      </div>
      <div className={styles.xAxis} style={columns} aria-hidden="true">
        {buckets.map((bucket) => (
          <span
            key={bucket.first}
            className={bucket.minor ? styles.minor : undefined}
          >
            {bucket.label}
          </span>
        ))}
      </div>
      {showsMissing && (
        <p className={styles.legend}>
          <span className={styles.missing} /> Belum diimpor
        </p>
      )}
      <details className={styles.table}>
        <summary>Lihat angkanya dalam tabel</summary>
        <IncomeTable buckets={past} />
      </details>
    </figure>
  );
}

/** Nothing was imported, while the café was open. */
const isUnfilled = (bucket: BucketTotal) =>
  bucket.recorded === 0 && bucket.missing.length > 0;

/** "1 hari belum diimpor", or why there is no amount. */
function noteOf(bucket: BucketTotal): string | undefined {
  const { recorded, missing, closed } = bucket;
  if (recorded === 0) {
    if (closed) return "Tutup";
    if (bucket.current && missing.length === 0) return "Belum diimpor";
    if (missing.length === 0) return "Belum ada catatan";
    if (missing.length === 1 && bucket.first === bucket.last)
      return "Belum diimpor";
  }
  return missing.length > 0
    ? `${missing.length} hari belum diimpor`
    : undefined;
}

type ReadoutProps = {
  bucket: BucketTotal;
  /** Where the bar is, from 0 at the left of the plot to 1 at the right. */
  place: number;
  plot: RefObject<HTMLDivElement | null>;
};

/** The numbers of one bar, above it. Near an edge it stays inside. */
function Readout({ bucket, place, plot }: ReadoutProps) {
  const box = useRef<HTMLDivElement>(null);
  const note = noteOf(bucket);
  const empty = bucket.recorded === 0;
  const details = empty
    ? []
    : [`${formatNumber(bucket.quantity)} terjual`, note].filter(Boolean);

  // Centred over the bar, but moved back where it would stick out. Measured
  // before it is shown, since its width depends on the numbers in it.
  useLayoutEffect(() => {
    const element = box.current;
    const area = element?.parentElement;
    if (!element || !area || !plot.current) return;
    const bounds = area.getBoundingClientRect();
    const { left, width } = plot.current.getBoundingClientRect();
    const middle = left - bounds.left + place * width;
    const room = bounds.width - element.offsetWidth;
    element.style.left = `${Math.min(Math.max(middle - element.offsetWidth / 2, 0), room)}px`;
  }, [bucket, place, plot]);

  return (
    <div ref={box} className={styles.box}>
      <strong>{empty ? note : formatRupiah(bucket.total)}</strong>
      <span>{bucket.name}</span>
      {details.length > 0 && <span>{details.join(" · ")}</span>}
    </div>
  );
}

/** The same numbers as the graph, also for screen readers. */
function IncomeTable({ buckets }: { buckets: BucketTotal[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Tanggal</th>
          <th scope="col">Terjual</th>
          <th scope="col">Pemasukan</th>
        </tr>
      </thead>
      <tbody>
        {buckets.toReversed().map((bucket) => {
          const note = noteOf(bucket);
          return (
            <tr key={bucket.first}>
              <th scope="row">
                {bucket.name}
                {note && <span className={styles.note}>{note}</span>}
              </th>
              <td>{formatNumber(bucket.quantity)}</td>
              <td>{formatRupiah(bucket.total)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
