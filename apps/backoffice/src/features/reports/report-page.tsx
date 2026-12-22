import type { Category, Report } from "@cerita-kopi/api";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { PeriodNav } from "../../components/period-nav.tsx";
import { formatPeriod } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { IncomeChart } from "./income-chart.tsx";
import { ItemRanking } from "./item-ranking.tsx";
import { MissingDays } from "./missing-days.tsx";
import { Payments } from "./payments.tsx";
import {
  groupings,
  keyNextTo,
  periodOf,
  spansOf,
  type Grouping,
  type Period,
  type Span,
} from "./periods.ts";
import { rankItems } from "./ranking.ts";
import { reportQuery } from "./reports.ts";
import { Stats } from "./stats.tsx";
import { isMissing, totalsOf } from "./totals.ts";
import styles from "./report-page.module.css";

const groupingLabels: Record<Grouping, string> = {
  hari: "Per hari",
  minggu: "Per minggu",
  bulan: "Per bulan",
};

const pageOf = (grouping: Grouping, key?: string) =>
  `/laporan?per=${grouping}${key ? `&periode=${key}` : ""}`;

export function ReportPage() {
  const today = useToday();
  const [search] = useSearchParams();
  const grouping =
    groupings.find((option) => option === search.get("per")) ?? "hari";
  const period = periodOf(grouping, search.get("periode") ?? "", today);
  const spans = spansOf(period, today);
  // While another period loads, the one before stays, a little lighter.
  const report = useQuery({
    ...reportQuery(spans.current),
    placeholderData: keepPreviousData,
  });
  const earlier = useQuery({
    ...reportQuery(spans.previous),
    placeholderData: keepPreviousData,
  });
  const menu = useQuery(menuQuery);
  const previous = keyNextTo(period, -1, today);
  const next = keyNextTo(period, 1, today);

  return (
    <Page title="Laporan" intro="Pemasukan dan menu yang terjual.">
      <div className={styles.filters}>
        <nav className={styles.groupings} aria-label="Satu batang untuk">
          {groupings.map((option) => (
            <Link
              key={option}
              to={pageOf(option)}
              replace
              aria-current={option === grouping ? "page" : undefined}
            >
              {groupingLabels[option]}
            </Link>
          ))}
        </nav>
        <nav className={styles.period} aria-label="Periode">
          <PeriodNav
            title={period.title}
            previous={
              previous
                ? {
                    to: pageOf(grouping, previous),
                    label: "Periode sebelumnya",
                  }
                : undefined
            }
            next={
              next
                ? { to: pageOf(grouping, next), label: "Periode berikutnya" }
                : undefined
            }
          />
        </nav>
      </div>
      <div
        className={styles.loaded}
        aria-busy={report.isPlaceholderData || earlier.isPlaceholderData}
      >
        <Loaded query={report}>
          {(found) => (
            <Loaded query={earlier}>
              {(before) => (
                <Loaded query={menu}>
                  {(categories) => (
                    <ReportOf
                      period={period}
                      spans={spans}
                      report={found}
                      earlier={before}
                      menu={categories}
                    />
                  )}
                </Loaded>
              )}
            </Loaded>
          )}
        </Loaded>
      </div>
    </Page>
  );
}

type ReportOfProps = {
  period: Period;
  spans: { current: Span; previous: Span };
  report: Report;
  earlier: Report;
  menu: Category[];
};

function ReportOf({ period, spans, report, earlier, menu }: ReportOfProps) {
  const today = useToday();
  const { permissions } = useUser();
  const { firstDay, days } = report;

  if (!firstDay) {
    return (
      <Section title="Belum ada penjualan">
        <p>Laporannya muncul setelah penjualan pertama diimpor.</p>
        {permissions.includes("sales") && (
          <div>
            <ButtonLink to="/penjualan/impor">Impor penjualan</ButtonLink>
          </div>
        )}
      </Section>
    );
  }

  const missing = days
    .filter((day) => isMissing(day, firstDay, today))
    .map(({ date }) => date);
  const compared = formatPeriod(spans.previous.from, spans.previous.to);

  return (
    <div className={styles.report}>
      <Stats report={report} earlier={earlier} earlierSpan={spans.previous} />
      {missing.length > 0 && <MissingDays dates={missing} />}
      <Section
        title={`Pemasukan ${groupingLabels[period.grouping].toLowerCase()}`}
      >
        <IncomeChart
          buckets={totalsOf(period.buckets, days, firstDay, today)}
        />
      </Section>
      <Payments days={days} />
      <Section
        title="Menu"
        intro={`Yang paling banyak terjual di atas, sebelum diskon. Panahnya dibanding ${compared}.`}
      >
        <ItemRanking
          items={rankItems(report.items, earlier.items, menu)}
          span={spans.current}
        />
      </Section>
    </div>
  );
}
