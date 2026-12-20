import Image from "next/image";
import button from "@/components/button.module.css";
import { BarScene } from "@/components/illustrations/bar-scene";
import { site } from "@/config/site";
import headline from "./headline.svg";
import styles from "./hero.module.css";

export function Hero() {
  return (
    <section className={`container ${styles.hero}`}>
      <div>
        <p className={styles.greeting}>selamat datang di {site.name}</p>
        <h1>
          <Image
            className={styles.headline}
            src={headline}
            alt="Ngopi dulu, cerita dulu."
            loading="eager"
            fetchPriority="high"
            unoptimized
          />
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
