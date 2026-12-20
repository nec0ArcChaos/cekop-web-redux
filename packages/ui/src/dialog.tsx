import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { closeDialog } from "./close-dialog.ts";
import styles from "./dialog.module.css";

type DialogProps = {
  title: string;
  /** Also called when someone presses Escape. Stop showing the window then. */
  onClose: () => void;
  /** Only as high as what is in it. */
  compact?: boolean;
  children: ReactNode;
};

/**
 * A window on top of the page. It opens as soon as it is shown. Close it with
 * `closeDialog`, which puts the focus back where it was.
 */
export function Dialog({ title, onClose, compact, children }: DialogProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={compact ? styles.compact : styles.dialog}
      aria-labelledby={id}
      tabIndex={-1}
      onClose={onClose}
      onKeyDown={(event) => {
        // The window can be inside a form, which Enter in a field would send.
        const { target, currentTarget } = event;
        const form = target instanceof HTMLInputElement && target.form;
        if (event.key === "Enter" && form && form.contains(currentTarget))
          event.preventDefault();
      }}
    >
      <div className={styles.header}>
        <h2 id={id}>{title}</h2>
        <button
          className={styles.close}
          type="button"
          aria-label="Tutup"
          onClick={closeDialog}
        >
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
