import { useId, type ComponentProps, type ReactNode } from "react";
import { useMistake } from "./form-context.ts";
import styles from "./form.module.css";

export type TextFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  name: string;
  hint?: string;
  /** A button at the end of the field. */
  action?: ReactNode;
};

export function TextField({
  label,
  name,
  hint,
  action,
  ...input
}: TextFieldProps) {
  const id = useId();
  const mistake = useMistake(name);
  const notes = [hint && `${id}-hint`, mistake && `${id}-mistake`];

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.box}>
        <input
          className={styles.input}
          id={id}
          name={name}
          aria-invalid={Boolean(mistake)}
          aria-describedby={notes.filter(Boolean).join(" ") || undefined}
          {...input}
        />
        {action}
      </div>
      {hint && (
        <p className={styles.hint} id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {mistake && (
        <p className={styles.error} id={`${id}-mistake`}>
          {mistake}
        </p>
      )}
    </div>
  );
}
