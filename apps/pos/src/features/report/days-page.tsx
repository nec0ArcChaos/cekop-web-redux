import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Waiting } from "@cerita-kopi/ui/waiting.tsx";
import { useQuery } from "@tanstack/react-query";
import { Page } from "../../components/page.tsx";
import { formatDay, useToday } from "../../lib/day.ts";
import { daysQuery } from "./days.ts";

export function DaysPage() {
  const days = useQuery(daysQuery);
  const today = useToday();

  return (
    <Page
      title="Struk harian"
      intro="Ringkasan penjualan setiap hari. File penjualan untuk back office juga dibuat di sini."
    >
      {days.error && <Notice kind="error">{days.error.message}</Notice>}
      {days.isPending && <Waiting />}
      {days.data?.length === 0 && <p>Belum ada penjualan.</p>}
      {days.data && days.data.length > 0 && (
        <LinkList>
          {days.data.map((day) => (
            <LinkRow key={day} to={`/harian/${day}`} title={formatDay(day)}>
              {day === today && <p>Hari ini</p>}
            </LinkRow>
          ))}
        </LinkList>
      )}
    </Page>
  );
}
