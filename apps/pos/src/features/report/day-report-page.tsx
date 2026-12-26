import { xlsxType } from "@cerita-kopi/excel/format.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { Segmented } from "../../components/segmented.tsx";
import { formatDay, isDay, useToday } from "../../lib/day.ts";
import type { Bill } from "../bills/bill.ts";
import { ExportButtons } from "../files/export-buttons.tsx";
import { calculate } from "../order/order.ts";
import { sheetFile, type SheetFormat } from "../receipt/sheet-file.ts";
import { SheetView } from "../receipt/sheet-view.tsx";
import type { DayReport } from "./day-report.ts";
import { daySheet } from "./day-sheet.ts";
import { salesFile, salesFileName } from "./sales-file.ts";
import { useDayReport } from "./use-day-report.ts";

export function DayReportPage() {
  const { day } = useParams();
  if (!isDay(day)) return <Navigate to="/harian" replace />;
  return <ShowDay key={day} day={day} />;
}

function ShowDay({ day }: { day: string }) {
  const { report, openBills, empty, error } = useDayReport(day);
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
          <SheetView sheet={daySheet(report)} label="Struk harian" />
          <SaveReceipt report={report} />
          <Export report={report} openBills={openBills} />
        </>
      )}
    </Page>
  );
}

const formats: { value: SheetFormat; label: string }[] = [
  { value: "pdf", label: "PDF" },
  { value: "png", label: "Gambar (PNG)" },
];

function SaveReceipt({ report }: { report: DayReport }) {
  const [format, setFormat] = useState<SheetFormat>("pdf");
  return (
    <Section
      title="Simpan struk"
      intro="Struk di atas dalam bentuk file, untuk dibagikan atau disimpan."
    >
      <Segmented
        label="Jenis file"
        options={formats}
        value={format}
        onChange={setFormat}
      />
      <ExportButtons
        label="Simpan struk"
        file={() =>
          sheetFile(
            daySheet(report, new Date()),
            format,
            `struk-harian-${report.day}`,
          )
        }
      />
    </Section>
  );
}

type ExportProps = { report: DayReport; openBills: Bill[] };

function Export({ report, openBills }: ExportProps) {
  const today = useToday();
  const unpaid = openBills.reduce(
    (sum, { order }) => sum + calculate(order).total,
    0,
  );

  return (
    <Section
      title="Ekspor penjualan"
      intro="File Excel untuk back office. File ini ditandatangani oleh aplikasi kasir, sehingga back office mengetahui jika angkanya diubah."
    >
      {report.day === today && (
        <p>
          Hari ini belum selesai. Ekspor lagi setelah kafe tutup agar semua
          penjualan masuk ke file.
        </p>
      )}
      {report.day === today && openBills.length > 0 && (
        <p>
          Masih ada {openBills.length} open bill dengan total{" "}
          <strong>{formatRupiah(unpaid)}</strong>. Penjualannya dicatat pada
          hari open bill dibayar.
        </p>
      )}
      <ExportButtons
        label="Ekspor penjualan"
        file={async () => ({
          name: salesFileName(report.day),
          type: xlsxType,
          content: await salesFile(report),
        })}
        next="Impor file itu di back office."
      />
    </Section>
  );
}
