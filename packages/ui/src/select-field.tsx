import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { Field, type FieldProps } from "./field.tsx";
import styles from "./form.module.css";

/** The children are the options. */
type SelectFieldProps = Omit<ComponentProps<"select">, "id"> & FieldProps;

export function SelectField({
  label,
  name,
  hint,
  ...select
}: SelectFieldProps) {
  return (
    <Field label={label} name={name} hint={hint}>
      {(field) => (
        <>
          <select className={styles.select} {...field} {...select} />
          <ChevronDown className={styles.arrow} size={20} aria-hidden="true" />
        </>
      )}
    </Field>
  );
}
