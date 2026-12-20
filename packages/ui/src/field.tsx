import { useId, type ReactNode } from "react";
import { useMistake } from "./form-context.ts";
import styles from "./form.module.css";

export type FieldProps = {
  label: string;
  name: string;
  hint?: string;
};

type InputProps = {
  id: string;
  name: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
};

/** What every field has: a label, a hint and a message if it is not right. */
export function Field({
  label,
  name,
  hint,
  children,
}: FieldProps & { children: (input: InputProps) => ReactNode }) {
  const id = useId();
  const mistake = useMistake(name);
  const notes = [hint && `${id}-hint`, mistake && `${id}-mistake`];

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.box}>
        {children({
          id,
          name,
          "aria-invalid": Boolean(mistake),
          "aria-describedby": notes.filter(Boolean).join(" ") || undefined,
        })}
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
