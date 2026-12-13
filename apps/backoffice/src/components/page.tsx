import type { ReactNode } from "react";
import { usePageTitle } from "./use-page-title.ts";
import styles from "./page.module.css";

type PageProps = {
  title: string;
  /** One line under the title. */
  intro?: string;
  children?: ReactNode;
};

export function Page({ title, intro, children }: PageProps) {
  usePageTitle(title);
  return (
    <div className={styles.page}>
      <header>
        <h1>{title}</h1>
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
