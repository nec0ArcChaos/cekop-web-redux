import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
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

type SectionProps = {
  title: string;
  /** One line under the title. */
  intro?: string;
  /** A plain one has no background, for lists that have their own. */
  look?: "card" | "plain";
  children: ReactNode;
};

export function Section({
  title,
  intro,
  look = "card",
  children,
}: SectionProps) {
  return (
    <section className={styles[look]}>
      <div>
        <h2>{title}</h2>
        {intro && <p className={styles.intro}>{intro}</p>}
      </div>
      {children}
    </section>
  );
}
