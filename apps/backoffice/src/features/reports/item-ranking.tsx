import { ArrowDown, ArrowUp, Download } from "lucide-react";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { downloadCsv, toCsv } from "../../lib/csv.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber } from "../../lib/numbers.ts";
import type { Span } from "./periods.ts";
import type { RankedItem } from "./ranking.ts";
import styles from "./item-ranking.module.css";

type ItemRankingProps = {
  items: RankedItem[];
  span: Span;
};

/** How many of each menu item were sold, with a bar to compare them. */
export function ItemRanking({ items, span }: ItemRankingProps) {
  const most = Math.max(1, ...items.map(({ quantity }) => quantity));

  return (
    <>
      <ol className={styles.items}>
        {items.map((item) => (
          <li key={item.code} className={styles.item}>
            <p className={styles.name}>{item.name}</p>
            <p className={styles.quantity}>{formatNumber(item.quantity)}</p>
            <span className={styles.track}>
              <span
                className={styles.fill}
                style={{ width: `${(item.quantity / most) * 100}%` }}
              />
            </span>
            <p className={styles.total}>
              {item.quantity > 0 ? formatRupiah(item.total) : "Tidak terjual"}
            </p>
            <Change now={item.quantity} before={item.before} />
          </li>
        ))}
      </ol>
      <div>
        <Button
          look="secondary"
          onClick={() => downloadCsv(fileName(span), csvOf(items))}
        >
          <Download size={18} aria-hidden="true" />
          Unduh untuk Excel
        </Button>
      </div>
    </>
  );
}

/** How many more or fewer than in the period before. */
function Change({ now, before }: { now: number; before: number }) {
  const difference = now - before;
  if (difference === 0) return <p className={styles.change}>Sama</p>;
  const Icon = difference > 0 ? ArrowUp : ArrowDown;
  return (
    <p className={styles.change}>
      <Icon size={14} aria-hidden="true" />
      <span className="visually-hidden">
        {difference > 0 ? "lebih banyak" : "lebih sedikit"}
      </span>
      {formatNumber(Math.abs(difference))}
    </p>
  );
}

const fileName = ({ from, to }: Span) => `penjualan-menu-${from}-${to}.csv`;

/** Plain numbers, so that a spreadsheet can count with them. */
function csvOf(items: RankedItem[]): string {
  return toCsv([
    [
      "Kode",
      "Menu",
      "Kategori",
      "Terjual",
      "Pemasukan (Rp)",
      "Sebelumnya terjual",
    ],
    ...items.map(({ code, name, category, quantity, total, before }) => [
      code,
      name,
      category || "Tidak ada di menu",
      quantity,
      total,
      before,
    ]),
  ]);
}
