import type { ComponentProps } from "react";
import { Field, type FieldProps } from "./field.tsx";
import styles from "./form.module.css";

type TextAreaFieldProps = Omit<ComponentProps<"textarea">, "id"> & FieldProps;

export function TextAreaField({
  label,
  name,
  hint,
  ...textArea
}: TextAreaFieldProps) {
  return (
    <Field label={label} name={name} hint={hint}>
      {(field) => (
        <textarea className={styles.textArea} {...field} {...textArea} />
      )}
    </Field>
  );
}
