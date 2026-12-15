import type { HTMLInputAutoCompleteAttribute } from "react";
import styles from "./reservation-form.module.css";

type TextFieldProps = {
  name: string;
  label: string;
  hint: string;
  value: string;
  maxLength: number;
  error?: string;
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
  rows,
  type = "text",
  autoComplete,
  onChange,
}: TextFieldProps) {
  const field = {
    className: styles.input,
    id: name,
    name,
    value,
    maxLength,
    autoComplete,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${name}-hint ${name}-error` : `${name}-hint`,
  };

  return (
    <div>
      <label className={styles.label} htmlFor={name}>
        {label}
      </label>
      <p className={styles.hint} id={`${name}-hint`}>
        {hint}
      </p>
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
