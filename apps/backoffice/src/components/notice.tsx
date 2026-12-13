import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./notice.module.css";

type NoticeProps = {
  kind: "error" | "success";
  children: ReactNode;
};

/** A message about what just happened. Screen readers read it out. */
export function Notice({ kind, children }: NoticeProps) {
  const Icon = kind === "error" ? CircleAlert : CircleCheck;
  return (
    <p className={styles[kind]} role={kind === "error" ? "alert" : "status"}>
      <Icon size={20} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
