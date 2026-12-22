import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import styles from "./page.module.css";

type PageProps = {
  title: string;
  /** One line under the title. */
  intro?: string;
  /** The page that this one belongs to. */
  parent?: { to: string; label: string };
  children?: ReactNode;
};

/** For the pages other than the till, which has its own layout. */
export function Page({ title, intro, parent, children }: PageProps) {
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
        <h1>{title}</h1>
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
  children: ReactNode;
};

export function Section({ title, intro, children }: SectionProps) {
  return (
    <section className={styles.section}>
      <div>
        <h2>{title}</h2>
        {intro && <p className={styles.intro}>{intro}</p>}
      </div>
      {children}
    </section>
  );
}
