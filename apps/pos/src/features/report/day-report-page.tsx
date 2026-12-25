import { xlsxType } from "@cerita-kopi/excel/format.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { Page, Section } from "../../components/page.tsx";
import { Segmented } from "../../components/segmented.tsx";
import { formatDay, isDay, useToday } from "../../lib/day.ts";
import { ExportButtons } from "../files/export-buttons.tsx";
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
          <SheetView sheet={daySheet(report)} label="Struk harian" />
          <SaveReceipt report={report} />
          <Export report={report} />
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
      intro="Struk di atas sebagai file, untuk dibagikan atau disimpan."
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

function Export({ report }: { report: DayReport }) {
  const today = useToday();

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
