import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { BarChart, TableNote, type Bar } from "../../components/bar-chart.tsx";
import { formatNumber } from "../../lib/numbers.ts";
import type { BucketTotal } from "./totals.ts";

/** The income per day, week or month, one bar each. */
export function IncomeChart({ buckets }: { buckets: BucketTotal[] }) {
  const past = buckets.filter((bucket) => !bucket.future);
  const bars = buckets.map((bucket): Bar => ({
    key: bucket.first,
    label: bucket.label,
    minor: bucket.minor,
    value: bucket.total,
    unknown: isUnfilled(bucket),
    future: bucket.future,
    readout: readoutOf(bucket),
  }));

  return (
    <BarChart
      bars={bars}
      label="Grafik pemasukan"
      legend={
        past.some(isUnfilled)
          ? [{ mark: "unknown", label: "Belum diimpor" }]
          : []
      }
      table={<IncomeTable buckets={past} />}
    />
  );
}

/** Nothing was imported, while the café was open. */
const isUnfilled = (bucket: BucketTotal) =>
  bucket.recorded === 0 && bucket.missing.length > 0;

/** "1 hari belum diimpor", or why there is no amount. */
function noteOf(bucket: BucketTotal): string | undefined {
  const { recorded, missing, closed } = bucket;
  if (recorded === 0) {
    if (closed) return "Tutup";
    if (bucket.current && missing.length === 0) return "Belum diimpor";
    if (missing.length === 0) return "Belum ada catatan";
    if (missing.length === 1 && bucket.first === bucket.last)
      return "Belum diimpor";
  }
  return missing.length > 0
    ? `${missing.length} hari belum diimpor`
    : undefined;
}

function readoutOf(bucket: BucketTotal): Bar["readout"] {
  const note = noteOf(bucket);
  if (bucket.recorded === 0)
    return { title: note ?? "", name: bucket.name, details: [] };
  return {
    title: formatRupiah(bucket.total),
    name: bucket.name,
    details: [`${formatNumber(bucket.quantity)} terjual`, note].filter(
      (detail) => detail !== undefined,
    ),
  };
}

/** The same numbers as the graph, also for screen readers. */
function IncomeTable({ buckets }: { buckets: BucketTotal[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Tanggal</th>
          <th scope="col">Terjual</th>
          <th scope="col">Pemasukan</th>
        </tr>
      </thead>
      <tbody>
        {buckets.toReversed().map((bucket) => {
          const note = noteOf(bucket);
          return (
            <tr key={bucket.first}>
              <th scope="row">
                {bucket.name}
                {note && <TableNote>{note}</TableNote>}
              </th>
              <td>{formatNumber(bucket.quantity)}</td>
              <td>{formatRupiah(bucket.total)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
