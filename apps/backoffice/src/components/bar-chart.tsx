import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { formatCompact } from "../lib/numbers.ts";
import { ticksFor } from "../lib/ticks.ts";
import styles from "./bar-chart.module.css";

export type Bar = {
  key: string;
  /** Under the bar, such as "12". Some bars go without, so that they fit. */
  label?: string;
  /** Hidden when the graph is narrow, so that the labels do not touch. */
  minor?: boolean;
  /** Below 0, the bar hangs down from the line, in another color. */
  value: number;
  /** Nothing is known yet: a small ring instead of a bar. */
  unknown?: boolean;
  /** Has not begun yet: room without a bar. Only the last bars can be. */
  future?: boolean;
  /** What is shown above the graph while the bar is pointed at. */
  readout: { title: string; name: string; details: string[] };
};

export type LegendItem = { mark: "bar" | "below" | "unknown"; label: string };

type BarChartProps = {
  bars: Bar[];
  /** What it is, for screen readers, such as "Grafik pemasukan". */
  label: string;
  legend?: LegendItem[];
  /** The same numbers, for whoever cannot see the graph or wants all of them. */
  table: ReactNode;
};

/** One bar for each day, week or month. Point at a bar to see its numbers. */
export function BarChart({ bars, label, legend = [], table }: BarChartProps) {
  const [active, setActive] = useState<number>();
  const plot = useRef<HTMLDivElement>(null);
  const past = bars.filter((bar) => !bar.future);
  const lastPast = past.length - 1;
  const values = past.map((bar) => bar.value);
  const ticks = ticksFor(Math.max(0, ...values), Math.min(0, ...values));
  const low = ticks[0];
  const span = (ticks.at(-1) ?? 0) - low || 1;
  const place = (amount: number) => `${((amount - low) / span) * 100}%`;
  const size = (amount: number) => `${(Math.abs(amount) / span) * 100}%`;
  const columns = {
    gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`,
  };

  function pointAt(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * bars.length);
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
            bar={bars[active]}
            place={(active + 0.5) / bars.length}
            plot={plot}
          />
        )}
      </div>
      <div className={styles.yAxis} aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={{ bottom: place(tick) }}>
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
        aria-label={`${label}. Pakai panah kiri dan kanan untuk melihat angkanya.`}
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
        {ticks
          .filter((tick) => tick !== 0)
          .map((tick) => (
            <span
              key={tick}
              className={styles.gridline}
              style={{ bottom: place(tick) }}
            />
          ))}
        <span className={styles.zero} style={{ bottom: place(0) }} />
        {bars.map((bar, i) => (
          <div
            key={bar.key}
            className={styles.column}
            data-active={i === active || undefined}
          >
            {bar.future ? null : bar.unknown ? (
              <span className={styles.unknown} style={{ bottom: place(0) }} />
            ) : (
              <span
                className={
                  bar.value < 0 ? `${styles.bar} ${styles.below}` : styles.bar
                }
                style={{
                  bottom: place(Math.min(bar.value, 0)),
                  height: size(bar.value),
                }}
              />
            )}
          </div>
        ))}
      </div>
      <div className={styles.xAxis} style={columns} aria-hidden="true">
        {bars.map((bar) => (
          <span key={bar.key} className={bar.minor ? styles.minor : undefined}>
            {bar.label}
          </span>
        ))}
      </div>
      {legend.length > 0 && (
        <ul className={styles.legend}>
          {legend.map(({ mark, label: name }) => (
            <li key={mark}>
              <span className={markClasses[mark]} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <details className={styles.table}>
        <summary>Lihat angkanya dalam tabel</summary>
        {table}
      </details>
    </figure>
  );
}

const markClasses: Record<LegendItem["mark"], string> = {
  bar: styles.swatch,
  below: `${styles.swatch} ${styles.below}`,
  unknown: styles.unknown,
};

/** A smaller line under the name in a row of the table. */
export function TableNote({ children }: { children: ReactNode }) {
  return <span className={styles.note}>{children}</span>;
}

type ReadoutProps = {
  bar: Bar;
  /** Where the bar is, from 0 at the left of the plot to 1 at the right. */
  place: number;
  plot: RefObject<HTMLDivElement | null>;
};

/** The numbers of one bar, above it. Near an edge it stays inside. */
function Readout({ bar, place, plot }: ReadoutProps) {
  const box = useRef<HTMLDivElement>(null);
  const { title, name, details } = bar.readout;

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
  }, [bar, place, plot]);

  return (
    <div ref={box} className={styles.box}>
      <strong>{title}</strong>
      <span>{name}</span>
      {details.length > 0 && <span>{details.join(" · ")}</span>}
    </div>
  );
}
