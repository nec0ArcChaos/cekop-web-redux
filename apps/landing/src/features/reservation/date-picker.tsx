import {
  formatLongDate,
  formatMonths,
  formatShortMonth,
  formatWeekday,
} from "./schedule";
import styles from "./reservation-form.module.css";

type DatePickerProps = {
  /** Empty until the visitor's browser has worked out today's date. */
  dates: string[];
  count: number;
  selected: string;
  error?: string;
  onSelect: (date: string) => void;
};

const monthOf = (date: string) => date.slice(0, "2026-12".length);

export function DatePicker({
  dates,
  count,
  selected,
  error,
  onSelect,
}: DatePickerProps) {
  const startsNewMonth = (i: number) =>
    i > 0 && monthOf(dates[i]) !== monthOf(dates[i - 1]);

  return (
    <fieldset className={styles.group}>
      <legend className={styles.label}>Tanggal</legend>
      <p className={styles.months}>
        {dates.length > 0
          ? formatMonths(dates[0], dates[dates.length - 1])
          : "Memuat tanggal…"}
      </p>

      <div className={styles.weekdays} aria-hidden="true">
        {dates.slice(0, 7).map((date) => (
          <span key={date}>{formatWeekday(date)}</span>
        ))}
      </div>

      <div className={styles.dates}>
        {dates.length === 0 &&
          Array.from({ length: count }, (_, i) => (
            <span key={i} className={styles.placeholder} />
          ))}
        {dates.map((date, i) => (
          <label key={date} className={styles.option}>
            <input
              type="radio"
              name="date"
              value={date}
              checked={date === selected}
              onChange={() => onSelect(date)}
              aria-label={formatLongDate(date)}
              aria-describedby={error && "date-error"}
            />
            <span className={styles.date}>
              {Number(date.slice(-2))}
              {startsNewMonth(i) && <small>{formatShortMonth(date)}</small>}
            </span>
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
