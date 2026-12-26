import { Button } from "@cerita-kopi/ui/button.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { usePageTitle } from "@cerita-kopi/ui/use-page-title.ts";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useRef, useState, type ReactNode } from "react";
import { formatTime } from "../../lib/moments.ts";
import { CashSummary } from "./cash-summary.tsx";
import type { CashCount, CashKind } from "./cash.ts";
import { CountForm } from "./count-form.tsx";
import { useCash } from "./use-cash.ts";
import styles from "./cash-page.module.css";

export function CashPage() {
  const cash = useCash();
  usePageTitle("Kas");

  return (
    <div className={styles.page}>
      <div>
        <h1>Kas</h1>
        <p className={styles.intro}>
          Cocokkan uang di laci dengan penjualan tunai hari ini.
        </p>
      </div>
      {cash.error && <Notice kind="error">{cash.error.message}</Notice>}
      {cash.isPending ? <Waiting /> : <Drawer key={cash.day} cash={cash} />}
    </div>
  );
}

function Drawer({ cash }: { cash: ReturnType<typeof useCash> }) {
  const { day, opening, closing, sold, soldLater, difference } = cash;
  return (
    <>
      <CountSection
        title="Uang awal"
        day={day}
        kind="opening"
        count={opening}
        question={
          <>
            <p>Hitung uang di laci sebelum ada penjualan.</p>
            {sold > 0 && (
              <p>
                Hari ini sudah ada penjualan tunai{" "}
                <strong>{formatRupiah(sold)}</strong>. Jumlah itu tidak perlu
                dihitung di sini.
              </p>
            )}
          </>
        }
      >
        {opening && (
          <p className={styles.amount}>{formatRupiah(opening.amount)}</p>
        )}
      </CountSection>
      {opening && (
        <CountSection
          title="Uang saat tutup"
          day={day}
          kind="closing"
          count={closing}
          outdated={soldLater !== 0}
          question={
            <p>
              Hitung semua uang di laci. Setelah disimpan, selisihnya akan
              ditampilkan.
            </p>
          }
        >
          <CashSummary cash={cash} />
          {closing?.note && <p>Catatan: {closing.note}</p>}
          {soldLater !== 0 ? (
            <p>
              Setelah dihitung,{" "}
              {soldLater > 0
                ? "ada penjualan tunai lagi"
                : "ada uang yang dikembalikan"}{" "}
              sebesar <strong>{formatRupiah(Math.abs(soldLater))}</strong>.
              Hitung lagi sebelum tutup.
            </p>
          ) : (
            difference !== 0 &&
            !closing?.note && (
              <p>
                Jika penyebabnya diketahui, ketuk Ubah, lalu tulis di catatan.
              </p>
            )
          )}
        </CountSection>
      )}
    </>
  );
}

type CountSectionProps = {
  title: string;
  day: string;
  kind: CashKind;
  count: CashCount | undefined;
  /** Whether money came in or went out after it. */
  outdated?: boolean;
  /** Above the form. */
  question: ReactNode;
  /** Once it is counted. */
  children: ReactNode;
};

/** Asks for a count if there is none, and shows it otherwise. */
function CountSection({
  title,
  day,
  kind,
  count,
  outdated,
  question,
  children,
}: CountSectionProps) {
  const [again, setAgain] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  function closeForm() {
    setAgain(false);
    // The button that had the focus is gone.
    heading.current?.focus();
  }

  return (
    <section className={styles.section}>
      <h2 ref={heading} tabIndex={-1}>
        {title}
      </h2>
      {count && !again ? (
        <>
          {children}
          <div className={styles.footer}>
            <p>
              Dihitung oleh {count.by}, {formatTime(count.at)}
            </p>
            <Button look="secondary" onClick={() => setAgain(true)}>
              {outdated ? "Hitung lagi" : "Ubah"}{" "}
              <span className="visually-hidden">{title.toLowerCase()}</span>
            </Button>
          </div>
        </>
      ) : (
        <>
          {question}
          <CountForm
            day={day}
            kind={kind}
            start={outdated ? { note: count?.note } : count}
            onSaved={closeForm}
            onStop={count && closeForm}
          />
        </>
      )}
    </section>
  );
}
