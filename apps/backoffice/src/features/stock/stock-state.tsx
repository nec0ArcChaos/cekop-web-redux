import { CircleAlert, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { StockState } from "./levels.ts";
import styles from "./stock-state.module.css";

const looks = {
  minus: { look: "error", label: "Minus" },
  empty: { look: "warning", label: "Habis" },
  low: { look: "warning", label: "Menipis" },
} as const;

/** Says what needs attention about the stock of an ingredient. */
export function StockStateLabel({ state }: { state: StockState }) {
  const { look, label } = looks[state];
  return <AttentionLabel look={look}>{label}</AttentionLabel>;
}

type AttentionLabelProps = {
  /** An error is wrong already, a warning is about to be. */
  look: "error" | "warning";
  children: ReactNode;
};

/** Says what needs attention in words, with an icon next to it. */
export function AttentionLabel({ look, children }: AttentionLabelProps) {
  const Icon = look === "error" ? CircleAlert : TriangleAlert;
  return (
    <span className={styles[look]}>
      <Icon size={16} aria-hidden="true" />
      {children}
    </span>
  );
}
