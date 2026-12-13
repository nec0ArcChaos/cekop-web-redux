import type { ComponentProps, ReactNode } from "react";
import { Field, type FieldProps } from "./field.tsx";
import styles from "./form.module.css";

export type TextFieldProps = Omit<ComponentProps<"input">, "id"> &
  FieldProps & {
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
  return (
    <Field label={label} name={name} hint={hint}>
      {(field) => (
        <>
          <input className={styles.input} {...field} {...input} />
          {action}
        </>
      )}
    </Field>
  );
}
