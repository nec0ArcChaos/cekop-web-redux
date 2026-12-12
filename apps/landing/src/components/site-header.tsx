import Link from "next/link";
import button from "./button.module.css";
import { Logo } from "./logo";
import styles from "./site-header.module.css";

export function SiteHeader() {
  return (
    <header className={`container ${styles.header}`}>
      <Logo />
      <Link className={button.primary} href="/#reservasi">
        Reservasi
      </Link>
    </header>
  );
}
