import type { ReservationDay } from "@cerita-kopi/api";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link, type LinkProps } from "react-router";
import {
  addDays,
  formatLongDate,
  formatMonths,
  formatWeekday,
} from "../../lib/dates.ts";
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
        {days.map(({ date, taken, places }) => (
          <li key={date}>
            <DateLink
              className={taken >= places ? styles.full : styles.day}
              date={date}
              aria-current={date === selected ? "page" : undefined}
            >
              <span className="visually-hidden">
                {formatLongDate(date)}, {taken} dari {places} tempat terisi
              </span>
              <span aria-hidden="true">
                {Number(date.slice(-2))}
                <small>
                  {taken >= places ? "Penuh" : `${taken}/${places}`}
                </small>
              </span>
            </DateLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Stays where the page is, and lets the back button skip the other dates. */
function DateLink({
  date,
  ...props
}: Omit<LinkProps, "to"> & { date: string }) {
  return <Link to={pageOn(date)} replace preventScrollReset {...props} />;
}
