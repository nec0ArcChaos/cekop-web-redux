import { useEffect, useRef } from "react";
import button from "@/components/button.module.css";
import { chatLink } from "./whatsapp";
import styles from "./reservation-form.module.css";

type RequestSentProps = {
  schedule: string;
  /** As the customer wrote it, so that they can spot a typo. */
  whatsapp: string;
  replyTime: string;
};

/** Shown when the café has the request. It waits there for the staff. */
export function RequestSent({
  schedule,
  whatsapp,
  replyTime,
}: RequestSentProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className={styles.handoff}>
      <h3 ref={heading} tabIndex={-1}>
        Reservasimu sudah kami terima
      </h3>
      <p className={styles.schedule}>{schedule}</p>
      <p>
        Konfirmasinya kami kirim lewat WhatsApp ke {whatsapp}. {replyTime}
      </p>
      <p className={styles.hint}>
        Ada yang mau diubah? Kabari kami lewat WhatsApp, ya.
      </p>
      <div className={styles.actions}>
        <a
          className={button.secondary}
          href={chatLink}
          target="_blank"
          rel="noopener"
        >
          Chat kami di WhatsApp
        </a>
      </div>
    </div>
  );
}
