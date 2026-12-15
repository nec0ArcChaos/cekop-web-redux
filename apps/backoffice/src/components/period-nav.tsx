import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import styles from "./period-nav.module.css";

type Period = { to: string; label: string };

type PeriodNavProps = {
  /** The period that is on the page, such as "Desember 2026". */
  title: string;
  previous: Period;
  /** Leave it out if there is nothing after this one. */
  next?: Period;
};

/** Shows another period on the same page. The back button skips all of them. */
export function PeriodNav({ title, previous, next }: PeriodNavProps) {
  return (
    <div className={styles.period}>
      <Arrow period={previous}>
        <ChevronLeft size={20} aria-hidden="true" />
      </Arrow>
      <p>{title}</p>
      {next && (
        <Arrow period={next}>
          <ChevronRight size={20} aria-hidden="true" />
        </Arrow>
      )}
    </div>
  );
}

type ArrowProps = { period: Period; children: ReactNode };

function Arrow({ period: { to, label }, children }: ArrowProps) {
  return (
    <Link
      className={styles.arrow}
      to={to}
      replace
      preventScrollReset
      aria-label={label}
    >
      {children}
    </Link>
  );
}
