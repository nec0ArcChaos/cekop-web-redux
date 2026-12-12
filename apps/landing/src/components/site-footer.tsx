import { site } from "@/config/site";
import { CupIcon } from "./cup-icon";
import styles from "./site-footer.module.css";

export function SiteFooter() {
  return (
    <footer className={`container ${styles.footer}`}>
      <p>
        © {new Date().getFullYear()} {site.name}
      </p>
      <p className={styles.note}>
        dibuat dengan secangkir kopi <CupIcon size={26} />
      </p>
    </footer>
  );
}
