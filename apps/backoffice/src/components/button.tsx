import type { ComponentProps } from "react";
import styles from "./button.module.css";

type ButtonProps = ComponentProps<"button"> & {
  look?: "primary" | "secondary";
};

export function Button({
  look = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return <button className={styles[look]} type={type} {...props} />;
}
