import { site } from "@/config/site";
import { describeDays } from "@/features/reservation/schedule";
import styles from "./how-it-works.module.css";

const { weekdays, times } = site.reservation;
// Written out, as in "dua sesi".
const counts = ["satu", "dua", "tiga", "empat", "lima", "enam"];
const sessionsADay = counts[times.length - 1] ?? times.length;

const steps = [
  {
    title: "Cerita sedikit",
    text: `Isi formulir dan tulis perasaanmu. Hanya ${sessionsADay} sesi ${describeDays(weekdays)}, supaya tiap cerita punya ruang.`,
  },
  {
    title: "Kami racik menunya",
    text: "Menu dan bartender kami pilihkan sesuai ceritamu.",
  },
  {
    title: "Ngopi & bercerita",
    text: "Bartender kami datang sesuai jadwal, kopi dibuat, kamu tinggal bicara.",
  },
];

export function HowItWorks() {
  return (
    <section className={`container ${styles.section}`} id="cara">
      <h2>Cara kerjanya simpel</h2>
      <p className={styles.intro}>
        Tanpa tes, tanpa formulir panjang. Cukup cerita sedikit, lalu kami yang
        datang.
      </p>
      <ol className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step.title}>
            <span className={styles.number}>
              <svg viewBox="0 0 72 72" aria-hidden="true">
                <path d="M43 7C23 2 7 16 6 36c-1 19 13 31 31 30 19-1 30-15 29-32C65 18 52 7 32 8" />
              </svg>
              {index + 1}
            </span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
