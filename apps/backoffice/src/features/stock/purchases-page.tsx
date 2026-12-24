import type { StockPurchase, StockUnit } from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Page, Section } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import {
  addMonths,
  firstDayOf,
  formatMonths,
  formatShortDate,
  lastDayOf,
  monthOf,
} from "../../lib/dates.ts";
import { sum } from "../../lib/numbers.ts";
import { useToday } from "../../lib/use-today.ts";
import { useChosenMonth } from "../sales/use-chosen-month.ts";
import { purchasesOfMonth, stockPage } from "./paths.ts";
import { formatQuantity } from "./quantity.ts";
import { purchasesQuery } from "./stock.ts";
import styles from "./purchases-page.module.css";

export function PurchasesPage() {
  const today = useToday();
  const month = useChosenMonth();
  const thisMonth = monthOf(today);
  const first = firstDayOf(month);
  const last = month === thisMonth ? today : lastDayOf(month);
  const purchases = useQuery({
    ...purchasesQuery(first, last),
    // An empty page in between would make the screen jump.
    placeholderData: keepPreviousData,
  });

  return (
    <Page
      title="Belanja"
      intro="Bahan yang dibeli untuk stok kafe dan reservasi."
      parent={stockPage}
      actions={<ButtonLink to="/stok/belanja/baru">Catat belanja</ButtonLink>}
    >
      <div className={styles.month}>
        <nav aria-label="Bulan">
          <PeriodNav
            title={formatMonths(first, last)}
            previous={{
              to: purchasesOfMonth(addMonths(month, -1)),
              label: "Bulan sebelumnya",
            }}
            next={
              month === thisMonth
                ? undefined
                : {
                    to: purchasesOfMonth(addMonths(month, 1)),
                    label: "Bulan berikutnya",
                  }
            }
          />
        </nav>
        <div className={styles.loaded} aria-busy={purchases.isPlaceholderData}>
          {purchases.data && <Total purchases={counted(purchases.data)} />}
        </div>
      </div>
      <div className={styles.loaded} aria-busy={purchases.isPlaceholderData}>
        <Loaded query={purchases}>
          {(all) => <Month month={month} purchases={all} />}
        </Loaded>
      </div>
    </Page>
  );
}

const counted = (purchases: StockPurchase[]) =>
  purchases.filter(({ cancelled }) => !cancelled);

/** The stock that was there already was paid for before. */
const spent = (purchases: StockPurchase[]) =>
  counted(purchases).filter(({ opening }) => !opening);

const totalOf = (purchases: StockPurchase[]) =>
  sum(purchases.map(({ price }) => price));

function Total({ purchases }: { purchases: StockPurchase[] }) {
  const opening = purchases.filter((purchase) => purchase.opening);
  return (
    <>
      <p className={styles.total}>{formatRupiah(totalOf(spent(purchases)))}</p>
      <p>
        {spent(purchases).length} kali dibeli
        {opening.length > 0 &&
          ` · stok awal senilai ${formatRupiah(totalOf(opening))}`}
      </p>
    </>
  );
}

type MonthProps = { month: string; purchases: StockPurchase[] };

function Month({ month, purchases }: MonthProps) {
  const cancelled = purchases.filter((purchase) => purchase.cancelled);
  if (!purchases.length) return <p>Belum ada belanja di bulan ini.</p>;

  return (
    <div className={styles.lists}>
      {spent(purchases).length > 0 && (
        <Section
          look="plain"
          title="Per bahan"
          intro="Dari yang paling banyak makan uang."
        >
          <ByIngredient month={month} purchases={spent(purchases)} />
        </Section>
      )}
      {counted(purchases).length > 0 && (
        <Section look="plain" title="Semua belanja">
          <PurchaseList purchases={counted(purchases)} />
        </Section>
      )}
      {cancelled.length > 0 && (
        <Section title="Dibatalkan" intro="Tidak dihitung lagi." look="plain">
          <PurchaseList purchases={cancelled} />
        </Section>
      )}
    </div>
  );
}

type Spending = {
  id: number;
  name: string;
  unit: StockUnit;
  quantity: number;
  price: number;
};

function ByIngredient({ month, purchases }: MonthProps) {
  const total = totalOf(purchases);
  const byIngredient = new Map<number, Spending>();
  for (const { ingredientId, ingredient, unit, quantity, price } of purchases) {
    const before = byIngredient.get(ingredientId);
    byIngredient.set(ingredientId, {
      id: ingredientId,
      name: ingredient,
      unit,
      quantity: (before?.quantity ?? 0) + quantity,
      price: (before?.price ?? 0) + price,
    });
  }
  const largestFirst = [...byIngredient.values()].sort(
    (a, b) => b.price - a.price || a.name.localeCompare(b.name),
  );

  return (
    <LinkList>
      {largestFirst.map(({ id, name, unit, quantity, price }) => (
        <LinkRow
          key={id}
          to={`/stok/bahan/${id}?bulan=${month}`}
          title={name}
          value={formatRupiah(price)}
        >
          <p>
            {formatQuantity(quantity, unit)}
            {total > 0 && ` · ${Math.round((price / total) * 100)}%`}
          </p>
        </LinkRow>
      ))}
    </LinkList>
  );
}

function PurchaseList({ purchases }: { purchases: StockPurchase[] }) {
  return (
    <LinkList>
      {purchases.map((purchase) => (
        <PurchaseRow key={purchase.id} purchase={purchase} />
      ))}
    </LinkList>
  );
}

function PurchaseRow({ purchase }: { purchase: StockPurchase }) {
  const { id, date, ingredient, unit, quantity, price, opening, shop } =
    purchase;
  const { cancelled } = purchase;
  return (
    <LinkRow
      to={`/stok/belanja/${id}`}
      title={ingredient}
      value={formatRupiah(price)}
    >
      <p>
        {[
          formatShortDate(date),
          formatQuantity(quantity, unit),
          opening ? "Stok awal" : shop,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {cancelled && <p>Dibatalkan: {cancelled.reason}</p>}
    </LinkRow>
  );
}
