import { Button } from "@cerita-kopi/ui/button.tsx";
import buttonStyles from "@cerita-kopi/ui/button.module.css";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { Page, Section } from "../../components/page.tsx";
import { formatLongMoment } from "../../lib/moments.ts";
import { useAccount } from "../accounts/session.ts";
import { compareMenus, readMenu, type MenuChanges } from "./menu-file.ts";
import {
  menuQuery,
  saveMenu,
  soldOutQuery,
  type Menu,
  type MenuItem,
} from "./menu.ts";
import styles from "./import-menu-page.module.css";

/** A file that someone chose, and what is in it. */
type Chosen = { file: string; items: MenuItem[]; mistakes: string[] };

export function ImportMenuPage() {
  const menu = useQuery(menuQuery);
  const [chosen, setChosen] = useState<Chosen>();
  const save = useSaveMenu();

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    save.reset();
    const read = readMenu(new Uint8Array(await file.arrayBuffer()));
    setChosen({ file: file.name, ...read });
  };

  return (
    <Page
      title="Menu"
      intro="Menu dan harga diatur di back office, lalu diimpor ke sini dengan file Excel."
    >
      <Section title="Menu sekarang">
        {menu.isPending && <Waiting />}
        {menu.error && <Notice kind="error">{menu.error.message}</Notice>}
        {menu.data === null && <p>Belum ada menu.</p>}
        {menu.data && <Summary menu={menu.data} />}
      </Section>

      <Section title="Impor menu">
        <p>
          Di back office, buka halaman Produk dan pilih <b>Unduh menu</b>.
          Setelah itu, pilih file tersebut di sini. Menu di kasir akan diganti
          seluruhnya dengan isi file. Tanda habis tidak berubah.
        </p>
        <div>
          <label className={`${buttonStyles.primary} ${styles.picker}`}>
            <Upload size={18} aria-hidden="true" />
            Pilih file menu
            <input
              className="visually-hidden"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => void choose(event)}
            />
          </label>
        </div>
      </Section>

      {chosen && menu.data !== undefined && (
        <Section title={chosen.file}>
          {chosen.mistakes.length > 0 ? (
            <Mistakes mistakes={chosen.mistakes} />
          ) : save.isSuccess ? (
            <Notice kind="success">Menu kasir sudah diganti.</Notice>
          ) : (
            <>
              <Changes
                changes={compareMenus(
                  menu.data?.items ?? [],
                  chosen.items,
                  formatPrice,
                )}
                first={!menu.data}
                count={chosen.items.length}
              />
              {save.error && <Notice kind="error">{save.error.message}</Notice>}
              <div className={styles.buttons}>
                <Button
                  aria-busy={save.isPending}
                  onClick={() => {
                    if (!save.isPending)
                      save.mutate({ file: chosen.file, items: chosen.items });
                  }}
                >
                  Pakai menu ini
                </Button>
                <Button look="secondary" onClick={() => setChosen(undefined)}>
                  Batal
                </Button>
              </div>
            </>
          )}
        </Section>
      )}
    </Page>
  );
}

function useSaveMenu() {
  const queryClient = useQueryClient();
  const { name } = useAccount();
  return useMutation({
    mutationFn: ({ file, items }: Pick<Menu, "file" | "items">) =>
      saveMenu({ items, file, importedAt: new Date(), importedBy: name }),
    onSettled: () =>
      Promise.all(
        [menuQuery, soldOutQuery].map(({ queryKey }) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

function Summary({ menu }: { menu: Menu }) {
  const categories = new Set(menu.items.map(({ category }) => category));
  return (
    <p>
      {menu.items.length} menu dalam {categories.size} kategori, dari{" "}
      {menu.file}. Diimpor oleh {menu.importedBy},{" "}
      {formatLongMoment(menu.importedAt)}.
    </p>
  );
}

function Mistakes({ mistakes }: { mistakes: string[] }) {
  return (
    <>
      <Notice kind="error">
        Menu kasir belum diganti. Perbaiki file itu, lalu pilih lagi.
      </Notice>
      <ul className={styles.list}>
        {mistakes.map((mistake) => (
          <li key={mistake}>{mistake}</li>
        ))}
      </ul>
    </>
  );
}

type ChangesProps = {
  changes: MenuChanges;
  /** Whether there is no menu yet. */
  first: boolean;
  count: number;
};

function Changes({ changes, first, count }: ChangesProps) {
  const { added, repriced, moved, removed, unpriced } = changes;
  const groups = [
    ["Harga berubah", repriced],
    ["Nama atau kategori berubah", moved],
    ["Tidak dijual lagi", removed],
    ["Belum ada harga, jadi belum bisa dijual", unpriced],
  ] as const;
  const nothing =
    !first &&
    !added.length &&
    !repriced.length &&
    !moved.length &&
    !removed.length;

  return (
    <div className={styles.changes}>
      <p>File ini berisi {count} menu yang dijual.</p>
      {nothing && <p>Tidak ada yang berubah dari menu sekarang.</p>}
      {!first && added.length > 0 && <Group title="Baru" lines={added} />}
      {groups.map(
        ([title, lines]) =>
          lines.length > 0 && <Group key={title} title={title} lines={lines} />,
      )}
    </div>
  );
}

function Group({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <ul className={styles.list}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
