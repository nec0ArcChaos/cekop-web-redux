import type { Finance, FinancePeriod } from "@cerita-kopi/api";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import {
  BarChart,
  TableNote,
  type Bar,
  type LegendItem,
} from "../../components/bar-chart.tsx";
import { formatProfit } from "./money.ts";
import type { Slot } from "./views.ts";

type Row = Slot & { period?: FinancePeriod };

/** The profit of every day or month, below the line for a loss. */
export function ProfitChart({
  slots,
  finance,
}: {
  slots: Slot[];
  finance: Finance;
}) {
  const periods = new Map(finance.periods.map((one) => [one.first, one]));
  const rows: Row[] = slots.map((slot) => ({
    ...slot,
    period: periods.get(slot.first),
  }));
  const past = rows.filter((row) => row.period);
  const bars = rows.map(({ first, label, minor, name, period }): Bar => ({
    key: first,
    label,
    minor,
    value: period?.total.profit ?? 0,
    unknown: period !== undefined && isUnknown(period),
    future: period === undefined,
    readout: {
      title:
        period && isUnknown(period)
          ? "Belum diimpor"
          : formatProfit(period?.total.profit ?? 0),
      name,
      details: period ? detailsOf(period) : [],
    },
  }));
  const legend: LegendItem[] = [{ mark: "bar", label: "Profit" }];
  if (past.some(({ period }) => period && period.total.profit < 0))
    legend.push({ mark: "below", label: "Rugi" });
  if (past.some(({ period }) => period && isUnknown(period)))
    legend.push({ mark: "unknown", label: "Belum diimpor" });

  return (
    <BarChart
      bars={bars}
      label="Grafik profit"
      legend={legend}
      table={<ProfitTable rows={past} />}
    />
  );
}

/** Nothing is known of it: no sales were imported and nothing else happened. */
function isUnknown({ recorded, missing, total }: FinancePeriod) {
  return (
    recorded === 0 && missing > 0 && total.income === 0 && total.expenses === 0
  );
}

function detailsOf(period: FinancePeriod): string[] {
  const { income, expenses } = period.total;
  const note = noteOf(period);
  return [
    `Pemasukan ${formatRupiah(income)}`,
    `Pengeluaran ${formatRupiah(expenses)}`,
    ...(note ? [note] : []),
  ];
}

/** Why the café's income can be missing. */
function noteOf({ first, last, closed, missing }: FinancePeriod) {
  if (closed) return "Tutup";
  if (missing === 0) return undefined;
  return first === last ? "Belum diimpor" : `${missing} hari belum diimpor`;
}

/** The same numbers as the graph, the latest first. */
function ProfitTable({ rows }: { rows: Row[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Tanggal</th>
          <th scope="col">Pemasukan</th>
          <th scope="col">Pengeluaran</th>
          <th scope="col">Profit</th>
        </tr>
      </thead>
      <tbody>
        {rows.toReversed().map(({ first, name, period }) => {
          if (!period) return null;
          const note = noteOf(period);
          const { income, expenses, profit } = period.total;
          return (
            <tr key={first}>
              <th scope="row">
                {name}
                {note && <TableNote>{note}</TableNote>}
              </th>
              <td>{formatRupiah(income)}</td>
              <td>{formatRupiah(expenses)}</td>
              <td>{formatRupiah(profit)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
