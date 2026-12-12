import { ReservationForm } from "@/features/reservation/reservation-form";
import styles from "./reservation.module.css";

export function Reservation() {
  return (
    <section className={`container ${styles.section}`} id="reservasi">
      <h2>Reservasi tempat</h2>
      <p className={styles.intro}>
        Pilih tanggal dan jam. Bartender ditentukan admin setelah reservasi
        masuk.
      </p>
      <div className={styles.card}>
        <ReservationForm />
      </div>
    </section>
  );
}
