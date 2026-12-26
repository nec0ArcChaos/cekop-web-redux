import { Button } from "@cerita-kopi/ui/button.tsx";
import buttonStyles from "@cerita-kopi/ui/button.module.css";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { useMutation } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { formatShortDay } from "../../lib/day.ts";
import { formatLongMoment } from "../../lib/moments.ts";
import { isCancelled } from "../bills/bill.ts";
import { countLost, readBackup, restore, type Backup } from "./backup.ts";
import styles from "./backup.module.css";

/** A year of orders is a few megabytes. */
const LARGEST_FILE = 200 * 1024 * 1024;

type Chosen =
  | { file: string; backup: Backup; lost: number }
  | { file: string; mistake: string };

type RestoreFormProps = { onRestored: () => Promise<unknown> | void };

/** Shows what is in a backup first, and replaces everything after a tap. */
export function RestoreForm({ onRestored }: RestoreFormProps) {
  const [chosen, setChosen] = useState<Chosen>();
  const put = useMutation({ mutationFn: restore, onSuccess: onRestored });

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    put.reset();
    try {
      if (file.size > LARGEST_FILE)
        throw new Error("File ini terlalu besar untuk file cadangan.");
      const backup = readBackup(await file.text());
      setChosen({ file: file.name, backup, lost: await countLost(backup) });
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      setChosen({ file: file.name, mistake: error.message });
    }
  };

  return (
    <div className={styles.restore}>
      <div>
        <label className={`${buttonStyles.secondary} ${styles.picker}`}>
          <Upload size={18} aria-hidden="true" />
          Pilih file cadangan
          <input
            className="visually-hidden"
            type="file"
            accept=".json,application/json"
            onChange={(event) => void choose(event)}
          />
        </label>
      </div>
      {chosen && "mistake" in chosen && (
        <Notice kind="error">{chosen.mistake}</Notice>
      )}
      {chosen && "backup" in chosen && (
        <div className={styles.chosen}>
          <p>
            <b>{chosen.file}</b>
          </p>
          <Contents backup={chosen.backup} />
          {chosen.lost > 0 && (
            <p>
              <b>
                {chosen.lost} pesanan di kasir ini tidak ada di cadangan, dan
                akan hilang.
              </b>
            </p>
          )}
          {put.error && <Notice kind="error">{put.error.message}</Notice>}
          <div className={styles.buttons}>
            <Button
              aria-busy={put.isPending}
              onClick={() => {
                if (!put.isPending) put.mutate(chosen.backup);
              }}
            >
              Pulihkan
            </Button>
            <Button look="secondary" onClick={() => setChosen(undefined)}>
              Batal
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Contents({ backup }: { backup: Backup }) {
  const { madeAt, accounts, bills = [], orders, menu } = backup;
  const open = bills.filter((bill) => !isCancelled(bill)).length;
  const days = orders.map(({ day }) => day).sort();
  const first = days.at(0);
  const last = days.at(-1);
  return (
    <ul className={styles.contents}>
      <li>Dibuat {formatLongMoment(madeAt)}</li>
      <li>{accounts.length} akun</li>
      <li>
        {orders.length} pesanan
        {first &&
          last &&
          (first === last
            ? `, tanggal ${formatShortDay(first)}`
            : `, dari ${formatShortDay(first)} sampai ${formatShortDay(last)}`)}
      </li>
      {open > 0 && <li>{open} open bill</li>}
      <li>{menu ? `${menu.items.length} menu` : "Belum ada menu"}</li>
    </ul>
  );
}
