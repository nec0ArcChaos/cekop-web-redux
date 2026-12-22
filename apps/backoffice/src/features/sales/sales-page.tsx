import type { DayTotal } from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import {
  addMonths,
  firstDayOf,
  formatMonths,
  lastDayOf,
  monthOf,
} from "../../lib/dates.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber, sum } from "../../lib/numbers.ts";
import { useToday } from "../../lib/use-today.ts";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { DayList, RecentDays } from "./day-list.tsx";
import { daysQuery } from "./sales.ts";
import { pageOfMonth, useChosenMonth } from "./use-chosen-month.ts";
import styles from "./sales-page.module.css";

export function SalesPage() {
  const user = useUser();

  return (
    <Page
      title="Penjualan"
      intro="Impor file penjualan dari kasir setelah kafe tutup."
      actions={
        <>
          {user.owner && (
            <ButtonLink look="secondary" to="/penjualan/kunci-kasir">
              Kunci kasir
            </ButtonLink>
          )}
          <ButtonLink to="/penjualan/impor">Impor penjualan</ButtonLink>
        </>
      }
    >
      {user.permissions.includes("sales_reports") ? (
        <SalesOfMonth />
      ) : (
        <RecentDays />
      )}
    </Page>
  );
}

function SalesOfMonth() {
  const today = useToday();
  const month = useChosenMonth();
  const thisMonth = monthOf(today);
  const first = firstDayOf(month);
  const last = month === thisMonth ? today : lastDayOf(month);
  const days = useQuery({
    ...daysQuery(first, last),
    // An empty page in between would make the screen jump.
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <div className={styles.month}>
        <nav aria-label="Bulan">
          <PeriodNav
            title={formatMonths(first, last)}
            previous={{
              to: pageOfMonth(addMonths(month, -1)),
              label: "Bulan sebelumnya",
            }}
            next={
              month === thisMonth
                ? undefined
                : {
                    to: pageOfMonth(addMonths(month, 1)),
                    label: "Bulan berikutnya",
                  }
            }
          />
        </nav>
        <div className={styles.loaded} aria-busy={days.isPlaceholderData}>
          {days.data && <Total days={days.data} />}
        </div>
      </div>
      <div className={styles.loaded} aria-busy={days.isPlaceholderData}>
        <Loaded query={days}>{(all) => <DayList days={all} />}</Loaded>
      </div>
    </>
  );
}

function Total({ days }: { days: DayTotal[] }) {
  const total = sum(days.map((day) => day.total));
  const quantity = sum(days.map((day) => day.quantity));
  return (
    <>
      <p className={styles.total}>{formatRupiah(total)}</p>
      <p>{formatNumber(quantity)} terjual</p>
    </>
  );
}
