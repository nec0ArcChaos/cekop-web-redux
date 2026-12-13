import type { ComponentProps } from "react";
import { Link } from "react-router";
import styles from "./button.module.css";

type Look = "primary" | "secondary";

export function Button({
  look = "primary",
  type = "button",
  ...props
}: ComponentProps<"button"> & { look?: Look }) {
  return <button className={styles[look]} type={type} {...props} />;
}

/** Looks like a button, but opens another page. */
export function ButtonLink({
  look = "primary",
  ...props
}: ComponentProps<typeof Link> & { look?: Look }) {
  return <Link className={styles[look]} {...props} />;
}
