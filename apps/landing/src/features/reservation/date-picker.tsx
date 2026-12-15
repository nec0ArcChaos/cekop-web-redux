import { useEffect, useState } from "react";
import type { Day } from "./days";
import {
  formatLongDate,
  formatMonths,
  formatShortMonth,
  formatWeekday,
} from "./schedule";
import styles from "./reservation-form.module.css";

type DatePickerProps = {
  /** Empty until the browser knows today's date, and the days have loaded. */
  days: Day[];
  /** How many places to show meanwhile. */
  count: number;
  selected: string;
  error?: string;
  onSelect: (date: string) => void;
};

const monthOf = (date: string) => date.slice(0, "2026-12".length);

const whyNot = {
  full: "reservasi penuh",
  closed: "tutup",
  over: "sudah lewat",
};

function nameOf({ date, status }: Day): string {
  const name = formatLongDate(date);
  return status === "open" ? name : `${name}, ${whyNot[status]}`;
}

export function DatePicker({
  days,
  count,
  selected,
  error,
  onSelect,
}: DatePickerProps) {
  // Phones have no hover, so tapping a full day shows the bubble for a moment.
  const [tapped, setTapped] = useState("");
  useEffect(() => {
    if (!tapped) return;
    const timer = setTimeout(() => setTapped(""), 2_000);
    return () => clearTimeout(timer);
  }, [tapped]);

  const startsNewMonth = (i: number) =>
    i > 0 && monthOf(days[i].date) !== monthOf(days[i - 1].date);

  return (
    <fieldset className={styles.group}>
      <legend className={styles.label}>Tanggal</legend>
      <p className={styles.months}>
        {days.length > 0
          ? formatMonths(days[0].date, days[days.length - 1].date)
          : "Memuat tanggal…"}
      </p>

      <div className={styles.weekdays} aria-hidden="true">
        {days.slice(0, 7).map(({ date }) => (
          <span key={date}>{formatWeekday(date)}</span>
        ))}
      </div>

      <div className={styles.dates}>
        {days.length === 0 &&
          Array.from({ length: count }, (_, i) => (
            <span key={i} className={styles.placeholder} />
          ))}
        {days.map((day, i) => (
          <label
            key={day.date}
            className={styles.option}
            data-status={day.status}
            data-tapped={day.date === tapped || undefined}
            onClick={
              day.status === "full" ? () => setTapped(day.date) : undefined
            }
          >
            <input
              type="radio"
              name="date"
              value={day.date}
              checked={day.date === selected}
              disabled={day.status !== "open"}
              onChange={() => onSelect(day.date)}
              aria-label={nameOf(day)}
              aria-describedby={error && "date-error"}
            />
            <span className={styles.date}>
              {Number(day.date.slice(-2))}
              {startsNewMonth(i) && (
                <small className={styles.month}>
                  {formatShortMonth(day.date)}
                </small>
              )}
              {day.status === "closed" && (
                <small className={styles.status}>Tutup</small>
              )}
            </span>
            {day.status === "full" && (
              <span className={styles.bubble} aria-hidden="true">
                Reservasi Penuh!
              </span>
            )}
          </label>
        ))}
      </div>

      {error && (
        <p className={styles.error} id="date-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
