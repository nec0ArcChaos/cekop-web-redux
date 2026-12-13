import { useId } from "react";
import styles from "./form.module.css";

type CheckboxGroupProps = {
  label: string;
  name: string;
  options: { value: string; label: string; hint: string }[];
  /** The values that are ticked to start with. */
  defaultValue?: string[];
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
}: CheckboxGroupProps) {
  const id = useId();

  return (
    <fieldset className={styles.group}>
      <legend className={styles.label}>{label}</legend>
      {options.map(({ value, label, hint }) => (
        <label className={styles.choice} key={value}>
          <input
            type="checkbox"
            name={name}
            value={value}
            defaultChecked={defaultValue.includes(value)}
            aria-labelledby={`${id}-${value}`}
            aria-describedby={`${id}-${value}-hint`}
          />
          <span id={`${id}-${value}`}>{label}</span>
          <span className={styles.hint} id={`${id}-${value}-hint`}>
            {hint}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
