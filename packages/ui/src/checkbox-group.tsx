import { useId } from "react";
import { useMistake } from "./form-context.ts";
import styles from "./form.module.css";

type CheckboxGroupProps = {
  label: string;
  name: string;
  options: { value: string; label: string; hint?: string }[];
  /** The values that are ticked to start with. */
  defaultValue?: string[];
  /** Puts the options next to each other, for short ones without a hint. */
  inline?: boolean;
};

/**
 * Boxes that together are one field. The form gets the values that are ticked
 * with `new FormData(form).getAll(name)`.
 */
export function CheckboxGroup({
  label,
  name,
  options,
  defaultValue = [],
  inline = false,
}: CheckboxGroupProps) {
  const id = useId();
  const mistake = useMistake(name);

  return (
    <fieldset
      className={styles.group}
      aria-describedby={mistake ? `${id}-mistake` : undefined}
    >
      <legend className={styles.label}>{label}</legend>
      <div className={inline ? styles.inline : undefined}>
        {options.map(({ value, label, hint }) => (
          <label className={styles.choice} key={value}>
            <input
              type="checkbox"
              name={name}
              value={value}
              defaultChecked={defaultValue.includes(value)}
              aria-invalid={Boolean(mistake)}
              aria-labelledby={`${id}-${value}`}
              aria-describedby={hint ? `${id}-${value}-hint` : undefined}
            />
            <span id={`${id}-${value}`}>{label}</span>
            {hint && (
              <span className={styles.hint} id={`${id}-${value}-hint`}>
                {hint}
              </span>
            )}
          </label>
        ))}
      </div>
      {mistake && (
        <p className={styles.error} id={`${id}-mistake`}>
          {mistake}
        </p>
      )}
    </fieldset>
  );
}
