import { site } from "@/config/site";
import { ReservationForm } from "@/features/reservation/reservation-form";
import styles from "./reservation.module.css";

export function Reservation() {
  return (
    <section className={`container ${styles.section}`} id="reservasi">
      <h2>Sesi curhat</h2>
      <p className={styles.intro}>
        Pilih tanggal dan jam, lalu ceritakan perasaanmu. Dari situ kami siapkan
        menu dan bartender yang pas.
      </p>
      <div className={styles.card}>
        <ReservationForm gateway={site.reservation.gateway} />
      </div>
    </section>
  );
}
