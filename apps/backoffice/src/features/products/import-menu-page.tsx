import { ApiError, type MenuChanges, type MenuRow } from "@cerita-kopi/api";
import {
  download,
  readFile,
  writeTemplate,
} from "@cerita-kopi/excel/format.ts";
import { menuFormat } from "@cerita-kopi/excel/menu.ts";
import { Download, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { Button, ButtonLink } from "@cerita-kopi/ui/button.tsx";
import buttonStyles from "@cerita-kopi/ui/button.module.css";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Page, Section } from "../../components/page.tsx";
import { MenuChangeList } from "./menu-change-list.tsx";
import { placeOf, toImport } from "./menu-file.ts";
import { useImportMenu, usePreviewMenu } from "./products.ts";
import styles from "./import-menu-page.module.css";

/** A file that someone chose, and what is in it. */
type Chosen = {
  name: string;
  rows: MenuRow[];
  /** The line in the file of each row. */
  lines: number[];
  mistakes: string[];
};

export function ImportMenuPage() {
  const [chosen, setChosen] = useState<Chosen>();
  const preview = usePreviewMenu();
  const save = useImportMenu();

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    preview.reset();
    save.reset();
    const read = readFile(menuFormat, new Uint8Array(await file.arrayBuffer()));
    const { rows, lines } = toImport(read.rows);
    const mistakes =
      read.mistakes.length || rows.length
        ? read.mistakes
        : ["File ini belum berisi menu."];
    setChosen({ name: file.name, rows, lines, mistakes });
    if (!mistakes.length) preview.mutate(rows);
  };

  const mistakes = chosen?.mistakes.length
    ? chosen.mistakes
    : mistakesOf(preview.error, chosen?.lines ?? []);

  return (
    <Page
      title="Impor menu"
      parent={{ to: "/produk", label: "Produk" }}
      intro="Ubah banyak menu sekaligus dari file Excel."
    >
      <Section title="Pilih file">
        <p>
          Pakai file dari <b>Unduh menu</b> di halaman Produk, atau format
          kosong untuk menu baru. Baca sheet Petunjuk di dalamnya. Menu yang
          tidak ada di file tetap seperti sekarang.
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
              download("format-menu.xlsx", writeTemplate(menuFormat))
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
                changes={preview.data}
                save={save}
                onSave={() => save.mutate(chosen.rows)}
                lines={chosen.lines}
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
      <ul className={styles.mistakes}>
        {mistakes.map((mistake) => (
          <li key={mistake}>{mistake}</li>
        ))}
      </ul>
    </>
  );
}

type PreviewProps = {
  changes: MenuChanges;
  save: { isPending: boolean; isSuccess: boolean; error: Error | null };
  onSave: () => void;
  lines: number[];
};

function Preview({ changes, save, onSave, lines }: PreviewProps) {
  const nothing = !changes.products.length && !changes.newCategories.length;
  if (nothing)
    return <p>Tidak ada yang berubah. Menunya sudah sama dengan file ini.</p>;

  return (
    <>
      <MenuChangeList changes={changes} />
      {save.isSuccess ? (
        <>
          <Notice kind="success">Menu tersimpan.</Notice>
          <div>
            <ButtonLink look="secondary" to="/produk">
              Lihat menu
            </ButtonLink>
          </div>
        </>
      ) : (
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
              Simpan perubahan
            </Button>
          </div>
        </>
      )}
    </>
  );
}
