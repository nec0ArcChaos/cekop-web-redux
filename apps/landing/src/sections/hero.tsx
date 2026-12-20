import button from "@/components/button.module.css";
import { BarScene } from "@/components/illustrations/bar-scene";
import { site } from "@/config/site";
import styles from "./hero.module.css";

export function Hero() {
  return (
    <section className={`container ${styles.hero}`}>
      <div>
        <p className={styles.greeting}>selamat datang di {site.name}</p>
        <h1 className={styles.headline}>
          <span>Ngopi dulu,</span>{" "}
          <span>
            <span className={styles.underlined}>
              cerita
              <svg
                viewBox="0 0 200 14"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M4 9c42-6 78-7 112-4 28 2 54 2 80-2" />
              </svg>
            </span>{" "}
            dulu.
          </span>
        </h1>
        <p className={styles.lead}>
          {site.description} Tempat kecil untuk beban yang besar.
        </p>
        <div className={styles.actions}>
          <a className={button.primary} href="#reservasi">
            Daftar sesi curhat
          </a>
          <a className={button.secondary} href="#cara">
            Gimana caranya?
          </a>
        </div>
      </div>
      <BarScene />
    </section>
  );
}
