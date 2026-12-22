import type { DayTotal } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { addDays, formatShortDate, nameOfDate } from "../../lib/dates.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { formatNumber } from "../../lib/numbers.ts";
import { useToday } from "../../lib/use-today.ts";
import { daysQuery } from "./sales.ts";

/** Today and yesterday, which is as far back as most employees can look. */
export function RecentDays() {
  const today = useToday();
  const days = useQuery(daysQuery(addDays(today, -1), today));
  return <Loaded query={days}>{(all) => <DayList days={all} />}</Loaded>;
}

/** The last day comes first. */
export function DayList({ days }: { days: DayTotal[] }) {
  const today = useToday();
  return (
    <LinkList>
      {days.toReversed().map((day) => (
        <DayRow key={day.date} day={day} name={nameOfDate(day.date, today)} />
      ))}
    </LinkList>
  );
}

type DayRowProps = { day: DayTotal; name?: string };

function DayRow({ day, name }: DayRowProps) {
  const { date, recorded, closed, manual, quantity, total } = day;
  const shortDate = formatShortDate(date);

  return (
    <LinkRow
      to={`/penjualan/${date}`}
      title={name ?? shortDate}
      value={
        recorded ? formatRupiah(total) : closed ? "Tutup" : "Belum diimpor"
      }
    >
      {name && <p>{shortDate}</p>}
      {recorded && (
        <p>
          {formatNumber(quantity)} terjual{manual && ", diisi manual"}
        </p>
      )}
    </LinkRow>
  );
}
