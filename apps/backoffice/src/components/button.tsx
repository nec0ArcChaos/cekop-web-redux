import type { ComponentProps } from "react";
import { Link } from "react-router";
import styles from "./button.module.css";

export type Look = "primary" | "secondary";

/**
 * Counts a double click as one. By the second one, something else can be in the
 * same place, such as the next button in a list.
 */
export function Button({
  look = "primary",
  type = "button",
  onClick,
  ...props
}: ComponentProps<"button"> & { look?: Look }) {
  return (
    <button
      className={styles[look]}
      type={type}
      onClick={(event) => {
        if (event.detail > 1) event.preventDefault();
        else onClick?.(event);
      }}
      {...props}
    />
  );
}

/** Looks like a button, but opens another page. */
export function ButtonLink({
  look = "primary",
  ...props
}: ComponentProps<typeof Link> & { look?: Look }) {
  return <Link className={styles[look]} {...props} />;
}
