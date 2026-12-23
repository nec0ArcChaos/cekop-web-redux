import type { Finance } from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import { monthOf } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { pageOfMonth } from "../expenses/units.ts";
import { MissingDays } from "../reports/missing-days.tsx";
import { ExpenseCategories } from "./expense-categories.tsx";
import { financeQuery } from "./finance.ts";
import { ProfitChart } from "./profit-chart.tsx";
import { Summary } from "./summary.tsx";
import { pageOf, shownOf, views, type Shown, type View } from "./views.ts";
import styles from "./finance-page.module.css";

const viewLabels: Record<View, string> = {
  hari: "Hari",
  bulan: "Bulan",
  tahun: "Tahun",
};

export function FinancePage() {
  const today = useToday();
  const [search] = useSearchParams();
  const view = views.find((one) => one === search.get("lihat")) ?? "bulan";
  const shown = shownOf(view, search.get("periode") ?? "", today);
  // While another period loads, the one before stays, a little lighter.
  const finance = useQuery({
    ...financeQuery(shown.from, shown.to, shown.step),
    placeholderData: keepPreviousData,
  });

  return (
    <Page
      title="Keuangan"
      intro="Pemasukan, pengeluaran, dan profit kafe dan reservasi."
    >
      <div className={styles.filters}>
        <nav className={styles.views} aria-label="Lihat per">
          {views.map((option) => (
            <Link
              key={option}
              to={pageOf(option)}
              replace
              aria-current={option === view ? "page" : undefined}
            >
              {viewLabels[option]}
            </Link>
          ))}
        </nav>
        <nav className={styles.period} aria-label="Periode">
          <PeriodNav
            title={shown.title}
            previous={{
              to: pageOf(view, shown.previous),
              label: "Periode sebelumnya",
            }}
            next={
              shown.next
                ? { to: pageOf(view, shown.next), label: "Periode berikutnya" }
                : undefined
            }
          />
        </nav>
      </div>
      <div className={styles.loaded} aria-busy={finance.isPlaceholderData}>
        <Loaded query={finance}>
          {(found) => <Overview shown={shown} finance={found} />}
        </Loaded>
      </div>
    </Page>
  );
}

type OverviewProps = { shown: Shown; finance: Finance };

function Overview({ shown, finance }: OverviewProps) {
  const expenses =
    shown.view === "tahun" ? "/pengeluaran" : pageOfMonth(monthOf(shown.from));

  return (
    <div className={styles.overview}>
      <Summary finance={finance} />
      {finance.missing.length > 0 && <MissingDays dates={finance.missing} />}
      {shown.slots.length > 0 && (
        <Section
          title={
            shown.view === "tahun" ? "Profit per bulan" : "Profit per hari"
          }
        >
          <ProfitChart slots={shown.slots} finance={finance} />
        </Section>
      )}
      <Section title="Pengeluaran per kategori">
        <ExpenseCategories totals={finance.categories} />
        <div>
          <ButtonLink look="secondary" to={expenses}>
            Lihat pengeluaran
          </ButtonLink>
        </div>
      </Section>
    </div>
  );
}
