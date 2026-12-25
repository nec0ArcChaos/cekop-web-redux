import type {
  Ingredient,
  IngredientHistory as History,
  StockMovement,
  StockUnit,
} from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Section } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import {
  addMonths,
  firstDayOf,
  formatMonths,
  formatShortDate,
  lastDayOf,
  monthOf,
} from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { useChosenMonth } from "../sales/use-chosen-month.ts";
import { formatQuantity } from "./quantity.ts";
import { AttentionLabel } from "./stock-state.tsx";
import { historyQuery } from "./stock.ts";
import styles from "./ingredient-history.module.css";

const movementNames: Record<StockMovement["kind"], string> = {
  purchase: "Belanja",
  opening: "Stok awal",
  sale: "Terjual di kafe",
  reservation: "Reservasi",
};

/** Where what changed the stock was written down. */
function pathOf({ kind, date, purchaseId, reservationId }: StockMovement) {
  if (kind === "sale") return `/penjualan/${date}`;
  if (kind === "reservation") return `/reservasi/${reservationId}`;
  return `/stok/belanja/${purchaseId}`;
}

/** What came in and went out of an ingredient, a month at a time. */
export function IngredientHistory({ ingredient }: { ingredient: Ingredient }) {
  const { id, unit } = ingredient;
  const today = useToday();
  const month = useChosenMonth();
  const thisMonth = monthOf(today);
  const first = firstDayOf(month);
  const last = month === thisMonth ? today : lastDayOf(month);
  const history = useQuery({
    ...historyQuery(id, first, last),
    // An empty list in between would make the screen jump.
    placeholderData: keepPreviousData,
  });
  const pageOf = (other: string) => `/stok/bahan/${id}?bulan=${other}`;

  return (
    <Section look="plain" title="Riwayat">
      <nav className={styles.month} aria-label="Bulan">
        <PeriodNav
          title={formatMonths(first, last)}
          previous={{
            to: pageOf(addMonths(month, -1)),
            label: "Bulan sebelumnya",
          }}
          next={
            month === thisMonth
              ? undefined
              : { to: pageOf(addMonths(month, 1)), label: "Bulan berikutnya" }
          }
        />
      </nav>
      <div className={styles.loaded} aria-busy={history.isPlaceholderData}>
        <Loaded query={history}>
          {(found) => (
            <Movements
              history={found}
              unit={unit}
              end={last === today ? "hari ini" : "di akhir bulan"}
            />
          )}
        </Loaded>
      </div>
    </Section>
  );
}

type MovementsProps = { history: History; unit: StockUnit; end: string };

function Movements({ history, unit, end }: MovementsProps) {
  const { before, after, movements } = history;
  return (
    <>
      <p>
        Sisa di awal bulan {formatQuantity(before, unit)}, {end}{" "}
        {formatQuantity(after, unit)}.
      </p>
      {movements.length > 0 ? (
        <LinkList>
          {movements.map((movement) => (
            <MovementRow
              key={pathOf(movement)}
              movement={movement}
              unit={unit}
            />
          ))}
        </LinkList>
      ) : (
        <p>Tidak ada yang masuk atau keluar di bulan ini.</p>
      )}
    </>
  );
}

type MovementRowProps = { movement: StockMovement; unit: StockUnit };

function MovementRow({ movement, unit }: MovementRowProps) {
  const { date, kind, quantity, amount, unpriced, balance } = movement;
  return (
    <LinkRow
      to={pathOf(movement)}
      title={movementNames[kind]}
      value={formatChange(quantity, unit)}
    >
      <p>
        {formatShortDate(date)} · {formatRupiah(amount)}
      </p>
      {unpriced && (
        <p>
          <AttentionLabel look="warning">Belum ada harga</AttentionLabel>
        </p>
      )}
      <p>Sisa {formatQuantity(balance, unit)}</p>
    </LinkRow>
  );
}

/** "+1.000 ml" for what came in, "-200 ml" for what went out. */
const formatChange = (quantity: number, unit: StockUnit) =>
  `${quantity > 0 ? "+" : ""}${formatQuantity(quantity, unit)}`;
