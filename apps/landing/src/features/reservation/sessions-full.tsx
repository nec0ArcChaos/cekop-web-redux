import button from "@/components/button.module.css";
import { chatLink } from "./whatsapp";
import styles from "./reservation-form.module.css";

/** Shown instead of the form while no request can get a session. */
export function SessionsFull() {
  return (
    <div className={styles.handoff}>
      <h3>Sesinya sedang penuh</h3>
      <p>
        Maaf, semua sesi untuk sekarang sudah terisi. Coba lagi beberapa hari
        lagi, ya.
      </p>
      <p className={styles.hint}>
        Ada yang mau ditanyakan? Kami tetap bisa dihubungi lewat WhatsApp.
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
