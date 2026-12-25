import { Link } from "react-router";
import styles from "./view-switch.module.css";

type View = { label: string; to: string; current: boolean };

type ViewSwitchProps = {
  /** What is chosen, for screen readers, such as "Lihat per". */
  label: string;
  views: View[];
};

/** Shows the same page another way, such as a day or a month at a time. */
export function ViewSwitch({ label, views }: ViewSwitchProps) {
  return (
    <nav className={styles.views} aria-label={label}>
      {views.map((view) => (
        <Link
          key={view.to}
          to={view.to}
          replace
          aria-current={view.current ? "page" : undefined}
        >
          {view.label}
        </Link>
      ))}
    </nav>
  );
}
