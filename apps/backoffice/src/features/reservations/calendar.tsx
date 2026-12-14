import type { ReservationDay } from "@cerita-kopi/api";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link, type LinkProps } from "react-router";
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
      <div className={styles.heading}>
        <DateLink
          className={styles.arrow}
          date={addDays(selected, -days.length)}
          aria-label="Dua minggu sebelumnya"
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </DateLink>
        <p>{formatMonths(first, last)}</p>
        <DateLink
          className={styles.arrow}
          date={addDays(selected, days.length)}
          aria-label="Dua minggu berikutnya"
        >
          <ChevronRight size={20} aria-hidden="true" />
        </DateLink>
      </div>
      <div className={styles.weekdays} aria-hidden="true">
        {days.slice(0, 7).map(({ date }) => (
          <span key={date}>{formatWeekday(date)}</span>
        ))}
      </div>
      <ul className={styles.days}>
        {days.map((day) => (
          <li key={day.date}>
            <DateLink
              className={lookOf(day)}
              date={day.date}
              aria-current={day.date === selected ? "page" : undefined}
            >
              <span className="visually-hidden">
                {formatLongDate(day.date)}, {describeDay(day)}
              </span>
              <DayLabel day={day} />
            </DateLink>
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

/** Stays where the page is, and lets the back button skip the other dates. */
function DateLink({
  date,
  ...props
}: Omit<LinkProps, "to"> & { date: string }) {
  return <Link to={pageOn(date)} replace preventScrollReset {...props} />;
}
