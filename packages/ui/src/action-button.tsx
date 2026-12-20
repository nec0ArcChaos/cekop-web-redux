import type { ReactNode } from "react";
import { Button } from "./button.tsx";
import { Notice } from "./notice.tsx";
import styles from "./action-button.module.css";

type ActionButtonProps = {
  /** The mutation that the button starts. */
  action: { isPending: boolean; error: Error | null };
  onClick: () => void;
  children: ReactNode;
};

/** Asks the server to do something, and shows it if that did not work. */
export function ActionButton({ action, onClick, children }: ActionButtonProps) {
  return (
    <div className={styles.action}>
      {action.error && <Notice kind="error">{action.error.message}</Notice>}
      <Button
        look="secondary"
        aria-busy={action.isPending}
        onClick={() => {
          if (!action.isPending) onClick();
        }}
      >
        {children}
      </Button>
    </div>
  );
}
