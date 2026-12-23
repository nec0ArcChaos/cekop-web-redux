import { ApiError, type ImportedDay } from "@cerita-kopi/api";
import { download } from "@cerita-kopi/excel/format.ts";
import { Download, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import buttonStyles from "@cerita-kopi/ui/button.module.css";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { ActionList, ActionRow } from "../../components/action-list.tsx";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatLongDate, formatMoment } from "../../lib/dates.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { SourceOf } from "./key-code.tsx";
import { placeOf, readSalesFile, salesTemplate } from "./sales-file.ts";
import type { ChosenFile } from "./sales-file.ts";
import { useImportSales, usePreviewSales } from "./sales.ts";
import styles from "./import-sales-page.module.css";

/** A day has one file. More than a month at once is not needed. */
const MOST_FILES = 31;

/** A chosen file, with what the server would do with it. */
type Checked = ChosenFile & { day?: ImportedDay };

export function ImportSalesPage() {
  const { permissions } = useUser();
  const [chosen, setChosen] = useState<Checked[]>();
  const preview = usePreviewSales();
  const save = useImportSales();

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (!files.length) return;
    save.reset();
    if (files.length > MOST_FILES) {
      setChosen([]);
      preview.reset();
      return;
    }
    const read = await Promise.all(
      files.map(async (file) =>
        readSalesFile(file.name, new Uint8Array(await file.arrayBuffer())),
      ),
    );
    const checked = withoutSameDay(read);
    setChosen(checked);
    const fine = checked.filter((file) => file.sales);
    const answers = await preview.mutateAsync(fine.map((file) => file.sales!));
    setChosen(
      checked.map((file) => {
        const at = fine.indexOf(file);
        if (at < 0) return file;
        const answer = answers[at];
        return answer.status === "fulfilled"
          ? { ...file, day: answer.value[0] }
          : { ...file, mistakes: mistakesOf(answer.reason, file.lines) };
      }),
    );
  };

  const ready = (chosen ?? []).filter(
    (file) => file.sales && file.day && !file.day.unchanged,
  );

  return (
    <Page
      title="Impor penjualan"
      parent={{ to: "/penjualan", label: "Penjualan" }}
      intro="Simpan penjualan dari file yang diekspor kasir."
    >
      <Section title="Pilih file">
        <p>
          Di POS, buka <b>Harian</b>, pilih tanggalnya, lalu bagikan file di{" "}
          <b>Ekspor penjualan</b> ke komputer ini. Kamu bisa memilih beberapa
          file sekaligus. Tanggal yang sudah ada penjualannya diganti dengan isi
          file, dan yang lama tetap tercatat.
        </p>
        {permissions.includes("finance") && (
          <p>
            Penjualan yang dicatat tanpa kasir bisa diisi di format kosong,
            dengan Kode kunci dan Tanda tangan dikosongkan. Penjualan itu
            ditandai <b>Diisi manual</b>.
          </p>
        )}
        <div className={styles.buttons}>
          <label className={buttonStyles.primary}>
            <Upload size={18} aria-hidden="true" />
            Pilih file Excel
            <input
              className="visually-hidden"
              type="file"
              multiple
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void choose(event)}
            />
          </label>
          {permissions.includes("finance") && (
            <Button
              look="secondary"
              onClick={() => download("format-penjualan.xlsx", salesTemplate())}
            >
              <Download size={18} aria-hidden="true" />
              Unduh format kosong
            </Button>
          )}
        </div>
      </Section>

      {chosen && (
        <Section title="File yang dipilih">
          {chosen.length === 0 ? (
            <Notice kind="error">
              Pilih paling banyak {MOST_FILES} file sekaligus.
            </Notice>
          ) : (
            <ActionList>
              {chosen.map((file, at) => (
                <FileRow
                  key={`${at} ${file.name}`}
                  file={file}
                  checking={preview.isPending}
                />
              ))}
            </ActionList>
          )}
          {!preview.isPending && chosen.length > 0 && (
            <SaveFiles
              files={chosen}
              ready={ready}
              save={save}
              onSave={() => save.mutate(ready.map((file) => file.sales!))}
            />
          )}
        </Section>
      )}
    </Page>
  );
}

/** Two files of the same day would replace each other. */
function withoutSameDay(files: ChosenFile[]): ChosenFile[] {
  const first = new Map<string, string>();
  return files.map((file) => {
    const date = file.sales?.date;
    if (!date) return file;
    const other = first.get(date);
    if (other === undefined) {
      first.set(date, file.name);
      return file;
    }
    return {
      ...file,
      sales: undefined,
      mistakes: [`Tanggalnya sama dengan file ${other}. Pilih salah satu.`],
    };
  });
}

/** Each field that the server pointed at, at its place in the file. */
function mistakesOf(error: unknown, lines: number[]): string[] {
  if (!(error instanceof ApiError)) return [String(error)];
  const fields = Object.entries(error.fields);
  if (!fields.length) return [error.message];
  return fields.map(([field, message]) => placeOf(field, message, lines));
}

type FileRowProps = { file: Checked; checking: boolean };

function FileRow({ file, checking }: FileRowProps) {
  const { name, sales, day, mistakes } = file;
  const title = sales ? formatLongDate(sales.date) : name;
  const note = sales ? name : undefined;

  if (mistakes.length) {
    return (
      <ActionRow title={title} note={note}>
        <ul className={styles.mistakes}>
          {mistakes.map((mistake) => (
            <li key={mistake}>{mistake}</li>
          ))}
        </ul>
      </ActionRow>
    );
  }
  if (!day) {
    return (
      <ActionRow title={title} note={note}>
        {checking && <p role="status">Memeriksa file...</p>}
      </ActionRow>
    );
  }
  return (
    <ActionRow title={title} note={note}>
      <Details
        items={{
          Dari: <SourceOf cashierKey={day.key} />,
          Terjual: `${formatNumber(day.quantity)} porsi`,
          Total: formatRupiah(day.total),
          "Tidak ada di menu": day.unknown.length
            ? `${day.unknown.join(", ")}. Namanya diambil dari file.`
            : undefined,
          Hasilnya: outcomeOf(day),
        }}
      />
    </ActionRow>
  );
}

function outcomeOf({ unchanged, replaces }: ImportedDay) {
  if (unchanged) return "Sudah tersimpan persis seperti ini, jadi dilewati.";
  if (!replaces) return "Penjualan baru.";
  const source = replaces.manual ? "yang diisi manual" : "dari kasir";
  return `Mengganti penjualan ${source} sebesar ${formatRupiah(replaces.total)}, yang diimpor ${replaces.savedBy}, ${formatMoment(replaces.savedAt)}.`;
}

type SaveFilesProps = {
  files: Checked[];
  ready: Checked[];
  save: { isPending: boolean; isSuccess: boolean; error: Error | null };
  onSave: () => void;
};

function SaveFiles({ files, ready, save, onSave }: SaveFilesProps) {
  const refused = files.filter((file) => file.mistakes.length).length;

  if (save.isSuccess) {
    return (
      <>
        <Notice kind="success">
          {formatNumber(ready.length)} penjualan tersimpan.
        </Notice>
        <div>
          <ButtonLink look="secondary" to="/penjualan">
            Lihat penjualan
          </ButtonLink>
        </div>
      </>
    );
  }
  return (
    <>
      {refused > 0 && (
        <Notice kind="error">
          {refused === files.length
            ? "Belum ada yang bisa disimpan. Perbaiki filenya, lalu pilih lagi."
            : `${formatNumber(refused)} file ada kesalahannya dan tidak ikut disimpan.`}
        </Notice>
      )}
      {save.error && <Notice kind="error">{save.error.message}</Notice>}
      {ready.length > 0 ? (
        <div>
          <Button
            aria-busy={save.isPending}
            onClick={() => {
              if (!save.isPending) onSave();
            }}
          >
            Simpan {formatNumber(ready.length)} penjualan
          </Button>
        </div>
      ) : (
        refused === 0 && <p>Tidak ada yang berubah.</p>
      )}
    </>
  );
}
