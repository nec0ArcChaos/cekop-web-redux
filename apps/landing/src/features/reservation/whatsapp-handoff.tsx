import { useEffect, useRef } from "react";
import button from "@/components/button.module.css";
import styles from "./reservation-form.module.css";

type WhatsappHandoffProps = {
  link: string;
  schedule: string;
  onEdit: () => void;
};

/** Shown after WhatsApp opens. The café only gets the message once it is sent. */
export function WhatsappHandoff({
  link,
  schedule,
  onEdit,
}: WhatsappHandoffProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className={styles.handoff}>
      <h3 ref={heading} tabIndex={-1}>
        Satu langkah lagi
      </h3>
      <p>
        Pesan reservasimu sudah siap di WhatsApp. Tekan kirim di sana supaya
        reservasinya kami terima.
      </p>
      <p className={styles.schedule}>{schedule}</p>
      <p className={styles.hint}>
        Setelah itu kami siapkan menu dan bartendernya, lalu admin mengirim
        konfirmasi lewat WhatsApp.
      </p>
      <div className={styles.actions}>
        <a
          className={button.primary}
          href={link}
          target="_blank"
          rel="noopener"
        >
          Buka WhatsApp lagi
        </a>
        <button className={button.secondary} type="button" onClick={onEdit}>
          Ubah reservasi
        </button>
      </div>
    </div>
  );
}
