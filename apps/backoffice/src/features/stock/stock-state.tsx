import { CircleAlert, TriangleAlert } from "lucide-react";
import type { StockState } from "./levels.ts";
import styles from "./stock-state.module.css";

const looks = {
  minus: { Icon: CircleAlert, label: "Minus" },
  empty: { Icon: TriangleAlert, label: "Habis" },
  low: { Icon: TriangleAlert, label: "Menipis" },
};

/** Says what needs attention in words, with an icon next to it. */
export function StockStateLabel({ state }: { state: StockState }) {
  const { Icon, label } = looks[state];
  return (
    <span className={styles[state]}>
      <Icon size={16} aria-hidden="true" />
      {label}
    </span>
  );
}
