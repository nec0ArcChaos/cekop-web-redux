import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import styles from "./link-list.module.css";

/** A list in which every row opens a page. */
export function LinkList({ children }: { children: ReactNode }) {
  return <ul className={styles.list}>{children}</ul>;
}

type LinkRowProps = {
  to: string;
  title: ReactNode;
  /** A short text at the end of the row. */
  value?: ReactNode;
  /** Smaller lines under the title. */
  children?: ReactNode;
};

export function LinkRow({ to, title, value, children }: LinkRowProps) {
  return (
    <li>
      <Link className={styles.row} to={to}>
        <div>
          <p className={styles.title}>{title}</p>
          <div className={styles.notes}>{children}</div>
        </div>
        <p className={styles.value}>{value}</p>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>
    </li>
  );
}
