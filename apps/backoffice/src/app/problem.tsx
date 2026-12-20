import { Button } from "@cerita-kopi/ui/button.tsx";
import { Logo } from "@cerita-kopi/ui/logo.tsx";
import styles from "./problem.module.css";

type ProblemProps = {
  title: string;
  message: string;
  action: string;
  onAction: () => void;
};

/** Fills the screen when there is no page to show. */
export function Problem({ title, message, action, onAction }: ProblemProps) {
  return (
    <main className={styles.problem}>
      <Logo />
      <div role="alert">
        <h1>{title}</h1>
        <p>{message}</p>
      </div>
      <Button onClick={onAction}>{action}</Button>
    </main>
  );
}

/** For mistakes in our own code, so the screen does not stay empty. */
export function CrashedPage() {
  return (
    <Problem
      title="Ada yang salah di halaman ini"
      message="Muat ulang halamannya. Kalau masih sama, kabari yang mengurus sistem."
      action="Muat ulang"
      onAction={() => window.location.reload()}
    />
  );
}
