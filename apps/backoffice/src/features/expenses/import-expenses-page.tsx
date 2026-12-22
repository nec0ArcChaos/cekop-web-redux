import {
  ApiError,
  type ExpenseRow,
  type ImportedExpenses,
} from "@cerita-kopi/api";
import {
  download,
  readFile,
  writeTemplate,
} from "@cerita-kopi/excel/format.ts";
import { expenseFormat } from "@cerita-kopi/excel/expenses.ts";
import { Download, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import buttonStyles from "@cerita-kopi/ui/button.module.css";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatNumber } from "../../lib/numbers.ts";
import { placeOf, toImport } from "./expense-file.ts";
import { useImportExpenses, usePreviewExpenses } from "./expenses.ts";
import styles from "./import-expenses-page.module.css";

/** A file that someone chose, and what is in it. */
type Chosen = {
  name: string;
  rows: ExpenseRow[];
  /** The line in the file of each row. */
  lines: number[];
  mistakes: string[];
};

export function ImportExpensesPage() {
  const [chosen, setChosen] = useState<Chosen>();
  const preview = usePreviewExpenses();
  const save = useImportExpenses();

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    preview.reset();
    save.reset();
    const read = readFile(
      expenseFormat,
      new Uint8Array(await file.arrayBuffer()),
    );
    const { rows, lines, mistakes: units } = toImport(read.rows);
    const found = [...read.mistakes, ...units];
    const mistakes =
      found.length || rows.length
        ? found
        : ["File ini belum berisi pengeluaran."];
    setChosen({ name: file.name, rows, lines, mistakes });
    if (!mistakes.length) preview.mutate(rows);
  };

  const mistakes = chosen?.mistakes.length
    ? chosen.mistakes
    : mistakesOf(preview.error, chosen?.lines ?? []);

  return (
    <Page
      title="Impor pengeluaran"
      parent={{ to: "/pengeluaran", label: "Pengeluaran" }}
      intro="Catat banyak pengeluaran sekaligus dari file Excel."
    >
      <Section title="Pilih file">
        <p>
          Isi format kosongnya, atau pakai file dari <b>Unduh bulan ini</b>.
          Baca sheet Petunjuk di dalamnya. Baris yang sudah tercatat dilewati,
          jadi file yang sama boleh diimpor lagi setelah ditambah barisnya.
        </p>
        <div className={styles.buttons}>
          <label className={buttonStyles.primary}>
            <Upload size={18} aria-hidden="true" />
            Pilih file Excel
            <input
              className="visually-hidden"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void choose(event)}
            />
          </label>
          <Button
            look="secondary"
            onClick={() =>
              download("format-pengeluaran.xlsx", writeTemplate(expenseFormat))
            }
          >
            <Download size={18} aria-hidden="true" />
            Unduh format kosong
          </Button>
        </div>
      </Section>

      {chosen && (
        <Section title={chosen.name}>
          {mistakes.length > 0 ? (
            <Mistakes mistakes={mistakes} />
          ) : preview.isPending ? (
            <p role="status">Membaca file...</p>
          ) : (
            preview.data && (
              <Preview
                found={preview.data}
                lines={chosen.lines}
                save={save}
                onSave={() => save.mutate(chosen.rows)}
              />
            )
          )}
        </Section>
      )}
    </Page>
  );
}

/** Each field that the server pointed at, at its place in the file. */
function mistakesOf(error: Error | null, lines: number[]): string[] {
  if (!error) return [];
  if (!(error instanceof ApiError) || !Object.keys(error.fields).length)
    return [error.message];
  return Object.entries(error.fields).map(([field, message]) =>
    placeOf(field, message, lines),
  );
}

function Mistakes({ mistakes }: { mistakes: string[] }) {
  return (
    <>
      <Notice kind="error">
        Belum ada yang disimpan. Perbaiki filenya, lalu pilih lagi.
      </Notice>
      <ul className={styles.list}>
        {mistakes.map((mistake) => (
          <li key={mistake}>{mistake}</li>
        ))}
      </ul>
    </>
  );
}

type PreviewProps = {
  found: ImportedExpenses;
  lines: number[];
  save: { isPending: boolean; isSuccess: boolean; error: Error | null };
  onSave: () => void;
};

function Preview({ found, lines, save, onSave }: PreviewProps) {
  const { added, total, skipped, newCategories } = found;
  const skippedLines = skipped.map((row) => lines[row]);

  return (
    <>
      <ul className={styles.list}>
        <li>
          {added > 0
            ? `${formatNumber(added)} pengeluaran baru, jumlahnya ${formatRupiah(total)}.`
            : "Tidak ada pengeluaran baru."}
        </li>
        {skipped.length > 0 && (
          <li>
            Sudah tercatat, jadi dilewati: baris {skippedLines.join(", ")}.
          </li>
        )}
        {newCategories.length > 0 && (
          <li>Kategori baru: {newCategories.join(", ")}.</li>
        )}
      </ul>
      {save.isSuccess ? (
        <>
          <Notice kind="success">Pengeluarannya sudah dicatat.</Notice>
          <div>
            <ButtonLink look="secondary" to="/pengeluaran">
              Lihat pengeluaran
            </ButtonLink>
          </div>
        </>
      ) : (
        added > 0 && (
          <>
            {mistakesOf(save.error, lines).map((mistake) => (
              <Notice key={mistake} kind="error">
                {mistake}
              </Notice>
            ))}
            <div>
              <Button
                aria-busy={save.isPending}
                onClick={() => {
                  if (!save.isPending) onSave();
                }}
              >
                Simpan {formatNumber(added)} pengeluaran
              </Button>
            </div>
          </>
        )
      )}
    </>
  );
}
