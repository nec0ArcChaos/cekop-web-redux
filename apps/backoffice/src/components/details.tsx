import { Fragment, type ReactNode } from "react";
import styles from "./details.module.css";

/** Names with what belongs to them, below each other. Skips empty ones. */
export function Details({ items }: { items: Record<string, ReactNode> }) {
  return (
    <dl className={styles.details}>
      {Object.entries(items)
        .filter(([, value]) => value)
        .map(([name, value]) => (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
    </dl>
  );
}
