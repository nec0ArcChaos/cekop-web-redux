import styles from "./logo.module.css";
import logo from "./logo.svg";

export function Logo() {
  return (
    <span className={styles.logo}>
      <img src={logo} alt="" width={56} height={56} />
      Cerita Kopi
    </span>
  );
}
