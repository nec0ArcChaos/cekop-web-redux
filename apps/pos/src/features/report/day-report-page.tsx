import { Button } from "@cerita-kopi/ui/button.tsx";
import { download } from "@cerita-kopi/excel/format.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useMutation } from "@tanstack/react-query";
import { Navigate, useParams } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { formatDay, isDay, useToday } from "../../lib/day.ts";
import { formatTime } from "../../lib/moments.ts";
import { CashSummary } from "../cash/cash-summary.tsx";
import { calculate } from "../order/order.ts";
import { nameOf } from "../payment/payment.ts";
import type { DayReport } from "./day-report.ts";
import { salesFile, salesFileName } from "./sales-file.ts";
import { useDayReport } from "./use-day-report.ts";
import styles from "./day-report-page.module.css";

export function DayReportPage() {
  const { day } = useParams();
  if (!isDay(day)) return <Navigate to="/harian" replace />;
  return <ShowDay key={day} day={day} />;
}

function ShowDay({ day }: { day: string }) {
  const { report, empty, error } = useDayReport(day);
  return (
    <Page
      title={formatDay(day)}
      parent={{ to: "/harian", label: "Struk harian" }}
    >
      {error && <Notice kind="error">{error.message}</Notice>}
      {!report && !error && <Waiting />}
      {empty && <p>Belum ada penjualan di tanggal ini.</p>}
      {report && !empty && (
        <>
          <Receipt report={report} />
          <Export report={report} />
        </>
      )}
    </Page>
  );
}

function Receipt({ report }: { report: DayReport }) {
  const { items, cancelled, drawer } = report;
  const counted = drawer.opening || drawer.closing;
  return (
    <section className={styles.receipt} aria-label="Struk harian">
      <div className={styles.header}>
        <p>Cerita Kopi</p>
        <h2>Struk harian</h2>
        <p className={styles.small}>{formatDay(report.day)}</p>
      </div>
      <dl className={styles.rows}>
        <Row name="Pesanan" value={String(report.orders)} />
      </dl>
      {items.length > 0 && (
        <ul className={styles.items} aria-label="Terjual">
          {items.map(({ code, name, price, quantity }) => (
            <li key={`${code} ${price}`}>
              <div>
                <p>{name}</p>
                <p className={styles.small}>
                  {quantity} × {formatRupiah(price)}
                </p>
              </div>
              <p>{formatRupiah(quantity * price)}</p>
            </li>
          ))}
        </ul>
      )}
      <dl className={styles.rows}>
        {report.discount > 0 && (
          <>
            <Row name="Subtotal" value={formatRupiah(report.subtotal)} />
            <Row name="Diskon" value={`−${formatRupiah(report.discount)}`} />
          </>
        )}
        <Row name="Total" value={formatRupiah(report.total)} strong />
        <Row name={paymentNames.cash} value={formatRupiah(report.cash)} />
        <Row name={paymentNames.qris} value={formatRupiah(report.qris)} />
      </dl>
      {cancelled.length > 0 && (
        <div>
          <h3>Dibatalkan</h3>
          <ul className={styles.items}>
            {cancelled.map((paid) => (
              <li key={paid.id}>
                <div>
                  <p>{nameOf(paid)}</p>
                  <p className={styles.small}>
                    {paid.cancellation?.reason}, oleh{" "}
                    {paid.cancellation?.by.name} jam{" "}
                    {paid.cancellation && formatTime(paid.cancellation.at)}
                  </p>
                </div>
                <p>
                  <s>{formatRupiah(calculate(paid.order).total)}</s>
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {counted && (
        <div>
          <h3>Kas</h3>
          <CashSummary cash={drawer} />
        </div>
      )}
    </section>
  );
}

type RowProps = { name: string; value: string; strong?: boolean };

const Row = ({ name, value, strong }: RowProps) => (
  <div className={strong ? styles.strong : undefined}>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);

function Export({ report }: { report: DayReport }) {
  const today = useToday();
  const name = salesFileName(report.day);
  const save = useMutation({
    mutationFn: async () => download(name, await salesFile(report)),
  });

  return (
    <Section
      title="Ekspor penjualan"
      intro="File Excel untuk back office. Kasir menandatanganinya, jadi back office tahu kalau angkanya diubah."
    >
      {report.day === today && (
        <p>
          Hari ini belum selesai. Ekspor lagi setelah kafe tutup, supaya semua
          penjualan ikut.
        </p>
      )}
      {save.error && <Notice kind="error">{save.error.message}</Notice>}
      {save.isSuccess && (
        <Notice kind="success">
          {name} sudah diunduh. Impor file itu di back office.
        </Notice>
      )}
      <div>
        <Button
          aria-busy={save.isPending}
          onClick={() => {
            if (!save.isPending) save.mutate();
          }}
        >
          Ekspor penjualan
        </Button>
      </div>
    </Section>
  );
}
