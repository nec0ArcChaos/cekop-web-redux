import type { ReactNode } from "react";
import styles from "./action-list.module.css";

/** A list inside a section, in which every row has a button of its own. */
export function ActionList({ children }: { children: ReactNode }) {
  return <ul className={styles.list}>{children}</ul>;
}

type ActionRowProps = {
  title: string;
  /** A smaller line under the title. */
  note?: ReactNode;
  action?: ReactNode;
  /** What needs the whole width, below the rest. */
  children?: ReactNode;
};

export function ActionRow({ title, note, action, children }: ActionRowProps) {
  return (
    <li className={styles.row}>
      <div>
        <p className={styles.title}>{title}</p>
        {note && <p className={styles.note}>{note}</p>}
      </div>
      {action}
      {children && <div className={styles.rest}>{children}</div>}
    </li>
  );
}
