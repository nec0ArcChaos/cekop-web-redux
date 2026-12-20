import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { addDays, daysBetween, formatLongDate } from "../../lib/dates.ts";
import { useToday } from "../../lib/use-today.ts";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { Calendar } from "./calendar.tsx";
import { describeDay } from "./describe-day.ts";
import { DateList, WaitingList } from "./reservation-list.tsx";
import { daysQuery, waitingQuery } from "./reservations.ts";
import { useChosenDate } from "./use-chosen-date.ts";

const twoWeeks = 14;

export function ReservationsPage() {
  const user = useUser();
  const date = useChosenDate();
  const waiting = useQuery(waitingQuery);

  return (
    <Page
      title="Reservasi"
      actions={
        <>
          {user.permissions.includes("reservation_settings") && (
            <ButtonLink look="secondary" to="/reservasi/pengaturan">
              Pengaturan
            </ButtonLink>
          )}
          <ButtonLink to={`/reservasi/baru?tanggal=${date}`}>
            <Plus size={20} aria-hidden="true" />
            Tambah
          </ButtonLink>
        </>
      }
    >
      <Loaded query={waiting}>
        {(all) => (
          <>
            {all.length > 0 && (
              <Section look="plain" title="Menunggu konfirmasi">
                <WaitingList reservations={all} />
              </Section>
            )}
            <Schedule date={date} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

/** Two weeks at a time, starting today, and what is planned on the date. */
function Schedule({ date }: { date: string }) {
  const today = useToday();
  const periods = Math.floor(daysBetween(today, date) / twoWeeks);
  const from = addDays(today, periods * twoWeeks);
  const days = useQuery({
    ...daysQuery(from, addDays(from, twoWeeks - 1)),
    placeholderData: keepPreviousData,
  });

  return (
    <Loaded query={days}>
      {(all) => {
        const day = all.find((one) => one.date === date);
        return (
          <>
            <Calendar days={all} selected={date} />
            <Section
              look="plain"
              title={
                date === today
                  ? `Hari ini, ${formatLongDate(date)}`
                  : formatLongDate(date)
              }
              intro={day && describeDay(day)}
            >
              <DateList date={date} />
            </Section>
          </>
        );
      }}
    </Loaded>
  );
}
