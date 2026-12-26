import { formatTime } from "../../lib/moments.ts";
import type { Cancellation } from "../payment/payment.ts";
import styles from "./cancelled-because.module.css";

type CancelledBecauseProps = { cancellation: Cancellation };

export function CancelledBecause({ cancellation }: CancelledBecauseProps) {
  const { reason, by, at } = cancellation;
  return (
    <p>
      {reason}
      <span className={styles.by}>
        Oleh {by.name}, {formatTime(at)}
      </span>
    </p>
  );
}
