import type { Sheet, SheetItem, SheetPart, SheetRow } from "./sheet.ts";
import styles from "./sheet-view.module.css";

type SheetViewProps = {
  sheet: Sheet;
  /** Names the receipt for screen readers. */
  label: string;
  /** The receipt is what the page is about, so its title heads the page. */
  main?: boolean;
};

/** A receipt on the screen. */
export function SheetView({ sheet, label, main = false }: SheetViewProps) {
  const { title, subtitle, parts, closing } = sheet;
  const Title = main ? "h1" : "h2";
  return (
    <section className={styles.receipt} aria-label={label}>
      <div className={styles.header}>
        <p>Cerita Kopi</p>
        <Title>{title}</Title>
        <p className={styles.small}>{subtitle}</p>
      </div>
      {parts.map((part, at) => (
        <Part key={at} part={part} />
      ))}
      {closing && <p className={styles.closing}>{closing}</p>}
    </section>
  );
}

function Part({ part }: { part: SheetPart }) {
  const content =
    part.kind === "rows" ? (
      <Rows rows={part.rows} />
    ) : (
      <Items label={part.label} items={part.items} />
    );
  if (!part.heading) return content;
  return (
    <div>
      <h3>{part.heading}</h3>
      {content}
    </div>
  );
}

const Rows = ({ rows }: { rows: SheetRow[] }) => (
  <dl className={styles.rows}>
    {rows.map(({ name, value, strong, outcome }) => (
      <div
        key={name}
        className={
          outcome ? styles[outcome] : strong ? styles.strong : undefined
        }
      >
        <dt>{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

type ItemsProps = { label: string | undefined; items: SheetItem[] };

const Items = ({ label, items }: ItemsProps) => (
  <ul className={styles.items} aria-label={label}>
    {items.map(({ name, note, value, struck }, at) => (
      <li key={at}>
        <div>
          <p>{name}</p>
          <p className={styles.small}>{note}</p>
        </div>
        <p>{struck ? <s>{value}</s> : value}</p>
      </li>
    ))}
  </ul>
);
