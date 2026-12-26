import styles from "./recovery-code.module.css";

/** Shown only once. Only a hash of it stays on the device. */
export function RecoveryCode({ code }: { code: string }) {
  return (
    <div className={styles.recovery}>
      <p>
        Jika admin lupa password, kode ini adalah satu-satunya cara untuk masuk
        lagi tanpa kehilangan data kasir.
      </p>
      <p className={styles.code} aria-label={`Kode pemulihan: ${code}`}>
        {code}
      </p>
      <p>
        Tulis di kertas dan simpan di tempat yang aman, jangan di perangkat ini.
        Kode ini hanya ditampilkan sekali.
      </p>
    </div>
  );
}
