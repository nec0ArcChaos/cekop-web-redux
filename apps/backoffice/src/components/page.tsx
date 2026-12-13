import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { usePageTitle } from "./use-page-title.ts";
import styles from "./page.module.css";

type PageProps = {
  title: string;
  /** One line under the title. */
  intro?: string;
  /** The page that this one belongs to. */
  parent?: { to: string; label: string };
  /** Buttons next to the title. */
  actions?: ReactNode;
  children?: ReactNode;
};

export function Page({ title, intro, parent, actions, children }: PageProps) {
  usePageTitle(title);
  return (
    <div className={styles.page}>
      <header>
        {parent && (
          <Link className={styles.parent} to={parent.to}>
            <ArrowLeft size={18} aria-hidden="true" />
            {parent.label}
          </Link>
        )}
        <div className={styles.heading}>
          <h1>{title}</h1>
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
        {intro && <p className={styles.intro}>{intro}</p>}
      </header>
      {children}
    </div>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
