import { BartenderPortrait } from "@/components/illustrations/bartender-portrait";
import styles from "./listening.module.css";

export function Listening() {
  return (
    <section className={styles.band} aria-label="Tentang bartender kami">
      <div className={`container ${styles.layout}`}>
        <div className={styles.portrait}>
          <BartenderPortrait />
        </div>
        <div className={styles.bubbles}>
          <blockquote className={styles.quote}>
            <p>
              Tidak ada jawaban benar atau salah di sini. Cerita saja yang ingin
              diceritakan.
            </p>
            <footer>pesan dari bartender kami</footer>
          </blockquote>
          <div className={styles.notice}>
            <p>
              <strong>
                Bartender kami pendengar, bukan pengganti psikolog profesional.
              </strong>
            </p>
            <p>Butuh bantuan serius? Kami bantu arahkan ke tenaga ahli.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
