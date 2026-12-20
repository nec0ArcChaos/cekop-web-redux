import type { HTMLInputAutoCompleteAttribute } from "react";
import styles from "./reservation-form.module.css";

type TextFieldProps = {
  name: string;
  label: string;
  hint?: string;
  value: string;
  maxLength: number;
  error?: string;
  /** Only said to screen readers. Others see a warning when it is empty. */
  required?: boolean;
  /** Makes it a text area with this many rows, which shows what is left. */
  rows?: number;
  type?: "text" | "tel";
  autoComplete?: HTMLInputAutoCompleteAttribute;
  onChange: (value: string) => void;
};

export function TextField({
  name,
  label,
  hint,
  value,
  maxLength,
  error,
  required,
  rows,
  type = "text",
  autoComplete,
  onChange,
}: TextFieldProps) {
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`]
    .filter(Boolean)
    .join(" ");
  const field = {
    className: styles.input,
    id: name,
    name,
    value,
    maxLength,
    autoComplete,
    "aria-required": required,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy || undefined,
  };

  return (
    <div>
      <label className={styles.label} htmlFor={name}>
        {label}
      </label>
      {hint && (
        <p className={styles.hint} id={`${name}-hint`}>
          {hint}
        </p>
      )}
      {rows ? (
        <>
          <textarea
            {...field}
            rows={rows}
            onChange={(event) => onChange(event.target.value)}
          />
          <p className={styles.count}>
            {value.length}/{maxLength}
          </p>
        </>
      ) : (
        <input
          {...field}
          type={type}
          inputMode={type === "tel" ? "tel" : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {error && (
        <p className={styles.error} id={`${name}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
