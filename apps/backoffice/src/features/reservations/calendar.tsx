import type { ReservationDay } from "@cerita-kopi/api";
import { Link } from "react-router";
import { PeriodNav } from "../../components/period-nav.tsx";
import {
  addDays,
  formatLongDate,
  formatMonths,
  formatWeekday,
} from "../../lib/dates.ts";
import { describeDay } from "./describe-day.ts";
import { pageOn } from "./use-chosen-date.ts";
import styles from "./calendar.module.css";

type CalendarProps = {
  /** Whole weeks. */
  days: ReservationDay[];
  selected: string;
};

/** Shows how full every day is, and opens the one that is chosen. */
export function Calendar({ days, selected }: CalendarProps) {
  const first = days[0].date;
  const last = days[days.length - 1].date;

  return (
    <nav className={styles.calendar} aria-label="Tanggal">
      <PeriodNav
        title={formatMonths(first, last)}
        previous={{
          to: pageOn(addDays(selected, -days.length)),
          label: "Dua minggu sebelumnya",
        }}
        next={{
          to: pageOn(addDays(selected, days.length)),
          label: "Dua minggu berikutnya",
        }}
      />
      <div className={styles.weekdays} aria-hidden="true">
        {days.slice(0, 7).map(({ date }) => (
          <span key={date}>{formatWeekday(date)}</span>
        ))}
      </div>
      <ul className={styles.days}>
        {days.map((day) => (
          <li key={day.date}>
            {/* The back button skips the other dates. */}
            <Link
              className={lookOf(day)}
              to={pageOn(day.date)}
              replace
              preventScrollReset
              aria-current={day.date === selected ? "page" : undefined}
            >
              <span className="visually-hidden">
                {formatLongDate(day.date)}, {describeDay(day)}
              </span>
              <DayLabel day={day} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const isFull = ({ taken, places }: ReservationDay) => taken >= places;

function lookOf(day: ReservationDay) {
  if (day.closed) return styles.closed;
  return isFull(day) ? styles.full : styles.day;
}

function DayLabel({ day }: { day: ReservationDay }) {
  const { date, taken, places, closed } = day;
  return (
    <span aria-hidden="true">
      {Number(date.slice(-2))}
      {closed && <small>Tutup</small>}
      {/* Someone can still be coming on a day that was closed later. */}
      {(!closed || taken > 0) && (
        <small>{isFull(day) ? "Penuh" : `${taken}/${places}`}</small>
      )}
    </span>
  );
}
