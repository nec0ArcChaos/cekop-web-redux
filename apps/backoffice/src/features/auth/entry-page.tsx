import type { ReactNode } from "react";
import { Logo } from "../../components/logo.tsx";
import { usePageTitle } from "../../components/use-page-title.ts";
import styles from "./entry-page.module.css";

type EntryPageProps = {
  title: string;
  children: ReactNode;
};

/** For the steps before someone gets to see the menu. */
export function EntryPage({ title, children }: EntryPageProps) {
  usePageTitle(title);
  return (
    <main className={styles.page}>
      <Logo />
      <div className={styles.panel}>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
